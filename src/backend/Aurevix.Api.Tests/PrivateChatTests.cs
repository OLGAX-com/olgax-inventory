using System.Diagnostics;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Admin.MasterData;
using Aurevix.Api.Modules.Branch;
using Aurevix.Api.Modules.Supplier;
using Aurevix.Api.Shared.Chat.Contracts;
using Aurevix.Api.Shared.Chat.Models;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Hosting.Server.Features;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class PrivateChatTests
{
    [Fact]
    public async Task Incomplete_direct_thread_does_not_break_valid_conversations_or_delete_history()
    {
        using var factory = new AuthenticationFactory();
        var admin = await CreateUserAsync(factory, "chat-orphan-admin", "Admin");
        var supplier = await CreateUserAsync(factory, "chat-orphan-peer", "Supplier");
        using var client = await LoginClientAsync(factory, admin);
        using var started = await client.PostAsJsonAsync(
            "/api/chat/conversations",
            new SharedChatStartDirectConversationInput { ContactId = supplier.UserName! }
        );
        Assert.Equal(HttpStatusCode.Created, started.StatusCode);
        var valid = (await started.Content.ReadFromJsonAsync<SharedChatConversationDto>())!;
        var incompleteId = Guid.NewGuid();
        await factory.MutateAsync(
            async (database, _) =>
            {
                database.ChatConversations.Add(
                    new ChatConversation
                    {
                        Id = incompleteId,
                        DirectConversationKey = Guid.NewGuid().ToString("N"),
                        Participants = [new ChatParticipant { UserId = admin.Id }],
                        Messages =
                        [
                            new ChatMessage
                            {
                                Id = Guid.NewGuid(),
                                SenderUserId = admin.Id,
                                Sequence = 1,
                                Body = "Isolated retained history",
                                ClientMessageId = Guid.NewGuid(),
                            },
                        ],
                    }
                );
                await database.SaveChangesAsync();
            }
        );
        var listed = await client.GetFromJsonAsync<SharedChatConversationDto[]>("/api/chat/conversations");
        Assert.Equal(valid.Id, Assert.Single(listed!).Id);
        using var sent = await client.PostAsJsonAsync(
            $"/api/chat/conversations/{valid.Id}/messages",
            new { clientMessageId = Guid.NewGuid(), body = "Valid conversation still works" }
        );
        Assert.Equal(HttpStatusCode.Created, sent.StatusCode);
        await using var verify = new ApplicationDbContext(factory.DatabaseOptions);
        Assert.True(await verify.ChatConversations.AnyAsync(item => item.Id == incompleteId));
        Assert.True(await verify.ChatMessages.AnyAsync(item => item.ConversationId == incompleteId));
        Assert.Equal(1, await verify.ChatParticipants.CountAsync(item => item.ConversationId == incompleteId));
    }

    [ChatBrowserFact]
    public async Task Admin_and_supplier_exchange_persisted_messages_in_separate_browser_sessions() =>
        await VerifyBrowserExchangeAsync(postgres: true);

    [SqliteChatBrowserFact]
    public async Task SQLite_Admin_with_incomplete_thread_and_supplier_exchange_messages_in_browsers() =>
        await VerifyBrowserExchangeAsync(postgres: false);

    private static async Task VerifyBrowserExchangeAsync(bool postgres)
    {
        using var factory = new AuthenticationFactory(postgres: postgres);
        factory.UseKestrel(options => options.Listen(IPAddress.Loopback, 0));
        var sender = await CreateUserAsync(factory, "browser.admin", "Admin");
        var recipient = await CreateUserAsync(factory, "browser.supplier", "Supplier");
        await factory.MutateAsync(
            async (database, _) =>
            {
                database.ChatConversations.Add(
                    new ChatConversation
                    {
                        Id = Guid.NewGuid(),
                        DirectConversationKey = Guid.NewGuid().ToString("N"),
                        Participants = [new ChatParticipant { UserId = sender.Id }],
                    }
                );
                await database.SaveChangesAsync();
            }
        );
        var addresses = factory.Services.GetRequiredService<IServer>().Features.Get<IServerAddressesFeature>()!;
        var start = new ProcessStartInfo("node")
        {
            WorkingDirectory = Environment.GetEnvironmentVariable("AUREVIX_CHAT_BROWSER_DIRECTORY")!,
            UseShellExecute = false,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            CreateNoWindow = true,
        };
        start.ArgumentList.Add("tests/shared-chat.browser.mjs");
        start.Environment["AUREVIX_CHAT_TEST_API"] = addresses.Addresses.Single();
        start.Environment["AUREVIX_CHAT_TEST_SENDER"] = sender.UserName;
        start.Environment["AUREVIX_CHAT_TEST_RECIPIENT"] = recipient.UserName;
        start.Environment["AUREVIX_CHAT_TEST_PASSWORD"] = factory.Password;
        using var process = Process.Start(start)!;
        var stdout = process.StandardOutput.ReadToEndAsync();
        var stderr = process.StandardError.ReadToEndAsync();
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(90));
        try
        {
            await process.WaitForExitAsync(timeout.Token);
        }
        finally
        {
            if (!process.HasExited)
                process.Kill(entireProcessTree: true);
        }
        var output = (await stdout + await stderr).Replace(factory.Password, "[redacted]", StringComparison.Ordinal);
        Assert.True(process.ExitCode == 0, output);
        Assert.Contains("Live Admin and Supplier exchange", output);
    }

    [Fact]
    public async Task Contact_directory_throttles_per_account_and_does_not_allow_caching()
    {
        using var factory = new AuthenticationFactory();
        using var supplier = await LoginClientAsync(
            factory,
            await CreateUserAsync(factory, "rate.supplier", "Supplier")
        );
        using var admin = await LoginClientAsync(factory, await CreateUserAsync(factory, "rate.admin", "Admin"));
        for (var request = 0; request < 30; request++)
        {
            using var response = await supplier.GetAsync("/api/chat/contacts");
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            Assert.True(response.Headers.CacheControl?.NoStore);
        }
        using var limited = await supplier.GetAsync("/api/chat/contacts");
        Assert.Equal(HttpStatusCode.TooManyRequests, limited.StatusCode);
        Assert.NotNull(limited.Headers.RetryAfter);
        // The limiter protects more than sign-in, so its message must not mention authentication.
        Assert.Equal(
            "{\"message\":\"Too many requests. Please wait and try again.\"}",
            await limited.Content.ReadAsStringAsync()
        );
        using var otherAccount = await admin.GetAsync("/api/chat/contacts");
        Assert.Equal(HttpStatusCode.OK, otherAccount.StatusCode);
    }

    [Fact]
    public async Task Contact_directory_filters_every_identity_role_before_pagination_and_keeps_option_b_chat_access()
    {
        using var factory = new AuthenticationFactory();
        var current = await CreateUserAsync(factory, "role-filter-current", "Admin");
        var targets = new Dictionary<string, ApplicationUser>();
        foreach (var role in RoleSeeder.RoleNames)
            targets.Add(role, await CreateUserAsync(factory, $"role-filter-{role.ToLowerInvariant()}", role));
        using var client = await LoginClientAsync(factory, current);

        var all = await client.GetFromJsonAsync<SharedChatContactPageDto>(
            "/api/chat/contacts?username=role-filter&page=1&pageSize=50"
        );
        Assert.Equal(RoleSeeder.RoleNames.Count, all!.TotalCount);
        Assert.DoesNotContain(all.Items, contact => contact.Username == current.UserName);
        Assert.DoesNotContain(all.Items, contact => contact.Id == current.Id);

        foreach (var (role, target) in targets)
        {
            var page = await client.GetFromJsonAsync<SharedChatContactPageDto>(
                $"/api/chat/contacts?username=role-filter&page=1&pageSize=20&role={role}"
            );
            var contact = Assert.Single(page!.Items);
            Assert.Equal(1, page.TotalCount);
            Assert.Equal(target.UserName, contact.Id);
            Assert.Contains(role, contact.Role);

            using var started = await client.PostAsJsonAsync(
                "/api/chat/conversations",
                new SharedChatStartDirectConversationInput { ContactId = contact.Id }
            );
            Assert.Equal(HttpStatusCode.Created, started.StatusCode);
        }
    }

    [Fact]
    public async Task Contact_directory_combines_search_and_role_pagination_and_includes_multi_role_users_once()
    {
        using var factory = new AuthenticationFactory();
        var current = await CreateUserAsync(factory, "multi-role-current", "WarehouseStaff");
        var multiRole = await CreateUserAsync(factory, "warehouse-match-00-multi", "WarehouseManager");
        await factory.MutateAsync(
            async (_, users) =>
            {
                var persisted = await users.FindByIdAsync(multiRole.Id);
                Assert.NotNull(persisted);
                Assert.True((await users.AddToRoleAsync(persisted, "WarehouseStaff")).Succeeded);
            }
        );
        for (var index = 1; index <= 24; index++)
            await CreateUserAsync(factory, $"warehouse-match-{index:00}", "WarehouseStaff");
        await CreateUserAsync(factory, "warehouse-match-supplier", "Supplier");
        using var client = await LoginClientAsync(factory, current);

        var pageOne = await client.GetFromJsonAsync<SharedChatContactPageDto>(
            "/api/chat/contacts?username=warehouse-match&page=1&pageSize=10&role=WarehouseStaff"
        );
        var pageThree = await client.GetFromJsonAsync<SharedChatContactPageDto>(
            "/api/chat/contacts?username=warehouse-match&page=3&pageSize=10&role=WarehouseStaff"
        );
        Assert.NotNull(pageOne);
        Assert.NotNull(pageThree);
        Assert.Equal(25, pageOne.TotalCount);
        Assert.Equal(10, pageOne.Items.Count);
        Assert.True(pageOne.HasMore);
        Assert.Equal(5, pageThree.Items.Count);
        Assert.False(pageThree.HasMore);
        var multi = Assert.Single(pageOne.Items, contact => contact.Username == multiRole.UserName);
        Assert.Contains("WarehouseManager", multi.Role);
        Assert.Contains("WarehouseStaff", multi.Role);
        Assert.DoesNotContain(pageOne.Items.Concat(pageThree.Items), contact => contact.Username == current.UserName);

        var searched = await client.GetFromJsonAsync<SharedChatContactPageDto>(
            "/api/chat/contacts?username=warehouse-match-00-multi&page=1&pageSize=20&role=WarehouseManager"
        );
        Assert.Equal(1, searched!.TotalCount);
        Assert.Equal(multiRole.UserName, Assert.Single(searched.Items).Username);
    }

    [Fact]
    public async Task Contact_directory_rejects_unknown_role_and_requires_authentication()
    {
        using var factory = new AuthenticationFactory();
        var account = await CreateUserAsync(factory, "role-validation", "Admin");
        using var client = await LoginClientAsync(factory, account);
        using var invalid = await client.GetAsync("/api/chat/contacts?role=UnknownRole");
        Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);

        using var anonymous = factory.NewClient();
        using var denied = await anonymous.GetAsync("/api/chat/contacts?role=UnknownRole");
        Assert.Equal(HttpStatusCode.Unauthorized, denied.StatusCode);
    }

    [Fact]
    public async Task Purchasing_manager_chat_is_private_idempotent_and_tracks_unread_messages()
    {
        using var factory = new AuthenticationFactory();
        var alice = await CreateUserAsync(factory, "sakith-chat", "PurchasingManager");
        var bob = await CreateUserAsync(factory, "amaya-chat", "PurchasingManager");
        var carol = await CreateUserAsync(factory, "sandeepa-chat", "Admin");
        var warehouseUser = await CreateUserAsync(factory, "warehouse-chat", "WarehouseManager");

        using var aliceClient = await LoginClientAsync(factory, alice);
        using var bobClient = await LoginClientAsync(factory, bob);
        using var carolClient = await LoginClientAsync(factory, carol);
        using var warehouseClient = await LoginClientAsync(factory, warehouseUser);

        var contactPage = await aliceClient.GetFromJsonAsync<SharedChatContactPageDto>(
            "/api/chat/contacts?username=amaya&page=1&pageSize=20"
        );
        var contacts = contactPage!.Items;
        Assert.Single(contacts);
        Assert.Equal(bob.UserName, contacts[0].Id);
        Assert.DoesNotContain(contacts, contact => contact.Id == bob.Id);
        Assert.Equal("PurchasingManager", contacts[0].Role);
        Assert.Equal(1, contactPage.TotalCount);
        Assert.DoesNotContain(contacts, item => item.Id == alice.UserName);

        using var created = await aliceClient.PostAsJsonAsync(
            "/api/chat/conversations",
            new SharedChatStartDirectConversationInput { ContactId = bob.UserName! }
        );
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var conversation = await created.Content.ReadFromJsonAsync<SharedChatConversationDto>();
        Assert.NotNull(conversation);
        Assert.Equal(bob.UserName, conversation.ContactId);

        using var reverse = await bobClient.PostAsJsonAsync(
            "/api/chat/conversations",
            new SharedChatStartDirectConversationInput { ContactId = alice.UserName! }
        );
        var sameConversation = await reverse.Content.ReadFromJsonAsync<SharedChatConversationDto>();
        Assert.Equal(conversation.Id, sameConversation!.Id);

        var clientMessageId = Guid.NewGuid();
        using var sent = await aliceClient.PostAsJsonAsync(
            $"/api/chat/conversations/{conversation.Id}/messages",
            new
            {
                clientMessageId,
                body = "Please review the supplier quotation.",
                senderUserId = carol.Id,
            }
        );
        Assert.Equal(HttpStatusCode.Created, sent.StatusCode);
        var sentJson = await sent.Content.ReadAsStringAsync();
        Assert.DoesNotContain("senderUserId", sentJson, StringComparison.OrdinalIgnoreCase);
        var message = System.Text.Json.JsonSerializer.Deserialize<SharedChatMessageDto>(
            sentJson,
            new System.Text.Json.JsonSerializerOptions(System.Text.Json.JsonSerializerDefaults.Web)
        );
        Assert.NotNull(message);
        Assert.True(message.IsMine);

        using var retried = await aliceClient.PostAsJsonAsync(
            $"/api/chat/conversations/{conversation.Id}/messages",
            new
            {
                clientMessageId,
                body = "Please review the supplier quotation.",
                senderUserId = carol.Id,
            }
        );
        Assert.Equal(HttpStatusCode.OK, retried.StatusCode);
        Assert.Equal(message.Id, (await retried.Content.ReadFromJsonAsync<SharedChatMessageDto>())!.Id);
        using var mismatchedRetry = await aliceClient.PostAsJsonAsync(
            $"/api/chat/conversations/{conversation.Id}/messages",
            new { clientMessageId, body = "A different message using the same id." }
        );
        Assert.Equal(HttpStatusCode.Conflict, mismatchedRetry.StatusCode);

        var bobConversations = await bobClient.GetFromJsonAsync<SharedChatConversationDto[]>("/api/chat/conversations");
        Assert.Single(bobConversations!);
        Assert.Equal(1, bobConversations!.Single().UnreadCount);

        using var hiddenHistory = await carolClient.GetAsync($"/api/chat/conversations/{conversation.Id}/messages");
        using var hiddenSend = await carolClient.PostAsJsonAsync(
            $"/api/chat/conversations/{conversation.Id}/messages",
            new { clientMessageId = Guid.NewGuid(), body = "Not a participant" }
        );
        using var hiddenRead = await carolClient.PostAsJsonAsync(
            $"/api/chat/conversations/{conversation.Id}/read",
            new SharedChatMarkReadInput { ThroughSequence = 1 }
        );
        Assert.Equal(HttpStatusCode.NotFound, hiddenHistory.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, hiddenSend.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, hiddenRead.StatusCode);

        using var markedRead = await bobClient.PostAsJsonAsync(
            $"/api/chat/conversations/{conversation.Id}/read",
            new SharedChatMarkReadInput { ThroughSequence = 1 }
        );
        Assert.Equal(HttpStatusCode.NoContent, markedRead.StatusCode);
        bobConversations = await bobClient.GetFromJsonAsync<SharedChatConversationDto[]>("/api/chat/conversations");
        Assert.Equal(0, bobConversations!.Single().UnreadCount);

        using var crossRoleStart = await warehouseClient.PostAsJsonAsync(
            "/api/chat/conversations",
            new SharedChatStartDirectConversationInput { ContactId = alice.UserName! }
        );
        Assert.Equal(HttpStatusCode.Created, crossRoleStart.StatusCode);
        var warehouseConversation = await crossRoleStart.Content.ReadFromJsonAsync<SharedChatConversationDto>();
        Assert.Equal(alice.UserName, warehouseConversation!.ContactId);
    }

    [Theory]
    [InlineData(2000, HttpStatusCode.Created)]
    [InlineData(2001, HttpStatusCode.BadRequest)]
    public async Task Message_accepts_at_most_two_thousand_characters(int length, HttpStatusCode expected)
    {
        using var factory = new AuthenticationFactory();
        var sender = await CreateUserAsync(factory, "length-sender", "PurchasingManager");
        var receiver = await CreateUserAsync(factory, "length-receiver", "Supplier");
        using var client = await LoginClientAsync(factory, sender);
        using var started = await client.PostAsJsonAsync(
            "/api/chat/conversations",
            new SharedChatStartDirectConversationInput { ContactId = receiver.UserName! }
        );
        var conversation = (await started.Content.ReadFromJsonAsync<SharedChatConversationDto>())!;

        using var response = await client.PostAsJsonAsync(
            $"/api/chat/conversations/{conversation.Id}/messages",
            new { clientMessageId = Guid.NewGuid(), body = new string('m', length) }
        );

        Assert.Equal(expected, response.StatusCode);
    }

    [Fact]
    public async Task Message_history_is_paginated_and_unauthorized_contacts_are_not_discoverable()
    {
        using var factory = new AuthenticationFactory();
        var alice = await CreateUserAsync(factory, "purchaser-a", "PurchasingManager");
        var bob = await CreateUserAsync(factory, "purchaser-b", "PurchasingManager");
        var inactive = await CreateUserAsync(factory, "purchaser-inactive", "PurchasingManager");
        await factory.MutateAsync(
            async (_, manager) =>
            {
                var persisted = await manager.FindByIdAsync(inactive.Id);
                Assert.NotNull(persisted);
                persisted.IsActive = false;
                Assert.True((await manager.UpdateAsync(persisted)).Succeeded);
            }
        );

        using var aliceClient = await LoginClientAsync(factory, alice);
        using var bobClient = await LoginClientAsync(factory, bob);
        using var anonymous = factory.NewClient();
        using var anonymousContacts = await anonymous.GetAsync("/api/chat/contacts");
        Assert.Equal(HttpStatusCode.Unauthorized, anonymousContacts.StatusCode);
        var contactPage = await aliceClient.GetFromJsonAsync<SharedChatContactPageDto>(
            "/api/chat/contacts?username=purchaser&page=1&pageSize=20"
        );
        var contacts = contactPage!.Items;
        Assert.DoesNotContain(contacts, contact => contact.Id == inactive.UserName);
        using var inactiveRecipient = await aliceClient.PostAsJsonAsync(
            "/api/chat/conversations",
            new SharedChatStartDirectConversationInput { ContactId = inactive.UserName! }
        );
        Assert.Equal(HttpStatusCode.NotFound, inactiveRecipient.StatusCode);

        using var response = await aliceClient.PostAsJsonAsync(
            "/api/chat/conversations",
            new SharedChatStartDirectConversationInput { ContactId = bob.UserName! }
        );
        var conversation = (await response.Content.ReadFromJsonAsync<SharedChatConversationDto>())!;
        for (var index = 0; index < 3; index++)
        {
            using var sent = await aliceClient.PostAsJsonAsync(
                $"/api/chat/conversations/{conversation.Id}/messages",
                new { clientMessageId = Guid.NewGuid(), body = $"Message {index + 1}" }
            );
            Assert.Equal(HttpStatusCode.Created, sent.StatusCode);
        }

        var firstPage = await bobClient.GetFromJsonAsync<SharedChatMessagePageDto>(
            $"/api/chat/conversations/{conversation.Id}/messages?pageSize=2"
        );
        Assert.NotNull(firstPage);
        Assert.Equal(new long[] { 2, 3 }, firstPage.Messages.Select(item => item.Sequence));
        Assert.True(firstPage.HasMore);
        Assert.Equal(2, firstPage.NextBeforeSequence);

        var olderPage = await bobClient.GetFromJsonAsync<SharedChatMessagePageDto>(
            $"/api/chat/conversations/{conversation.Id}/messages?beforeSequence=2&pageSize=2"
        );
        Assert.Single(olderPage!.Messages);
        Assert.Equal(1, olderPage.Messages[0].Sequence);
        Assert.False(olderPage.HasMore);
    }

    [Theory]
    [InlineData("Admin", "Supplier")]
    [InlineData("Supplier", "Admin")]
    [InlineData("Supplier", "PurchasingManager")]
    [InlineData("WarehouseManager", "WarehouseStaff")]
    [InlineData("WarehouseStaff", "WarehouseManager")]
    [InlineData("PurchasingManager", "WarehouseStaff")]
    [InlineData("BranchStaff", "WarehouseManager")]
    [InlineData("WarehouseManager", "BranchManager")]
    [InlineData("BranchManager", "BranchStaff")]
    [InlineData("Supplier", "Supplier")]
    [InlineData("BranchManager", "Supplier")]
    [InlineData("WarehouseStaff", "Admin")]
    public async Task Any_active_role_can_start_and_reply_to_cross_role_private_chat(
        string senderRole,
        string recipientRole
    )
    {
        using var factory = new AuthenticationFactory();
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var sender = await CreateUserAsync(factory, $"sender-{suffix}", senderRole);
        var recipient = await CreateUserAsync(factory, $"recipient-{suffix}", recipientRole);
        using var senderClient = await LoginClientAsync(factory, sender);
        using var recipientClient = await LoginClientAsync(factory, recipient);

        var directory = await senderClient.GetFromJsonAsync<SharedChatContactPageDto>(
            $"/api/chat/contacts?username=recipient-{suffix}&page=1&pageSize=20"
        );
        Assert.NotNull(directory);
        var contact = Assert.Single(directory.Items);
        Assert.Equal(recipient.UserName, contact.Id);
        Assert.Contains(recipientRole, contact.Role);

        using var started = await senderClient.PostAsJsonAsync(
            "/api/chat/conversations",
            new SharedChatStartDirectConversationInput { ContactId = recipient.UserName! }
        );
        Assert.Equal(HttpStatusCode.Created, started.StatusCode);
        var senderView = (await started.Content.ReadFromJsonAsync<SharedChatConversationDto>())!;
        using var recipientList = await recipientClient.GetAsync("/api/chat/conversations");
        Assert.Equal(HttpStatusCode.OK, recipientList.StatusCode);
        var recipientConversations = await recipientList.Content.ReadFromJsonAsync<SharedChatConversationDto[]>();
        var recipientView = Assert.Single(recipientConversations!);
        Assert.Equal(senderView.Id, recipientView.Id);
        Assert.Contains(senderRole, recipientView.Role);

        using var reply = await recipientClient.PostAsJsonAsync(
            $"/api/chat/conversations/{senderView.Id}/messages",
            new { clientMessageId = Guid.NewGuid(), body = "Cross-role reply" }
        );
        Assert.Equal(HttpStatusCode.Created, reply.StatusCode);
        using var senderHistory = await senderClient.GetAsync($"/api/chat/conversations/{senderView.Id}/messages");
        Assert.Equal(HttpStatusCode.OK, senderHistory.StatusCode);
        var messages = await senderHistory.Content.ReadFromJsonAsync<SharedChatMessagePageDto>();
        Assert.Equal("Cross-role reply", Assert.Single(messages!.Messages).Body);
    }

    [Fact]
    public async Task Contact_directory_is_stably_paginated_searches_display_name_and_includes_pending_accounts()
    {
        using var factory = new AuthenticationFactory();
        var current = await CreateUserAsync(factory, "directory-current", "Admin");
        var first = await CreateUserAsync(factory, "directory-001", "BranchStaff");
        var second = await CreateUserAsync(factory, "directory-002", "Supplier");
        var incomplete = await CreateUserAsync(factory, "directory-incomplete", "Supplier");
        await factory.MutateAsync(
            async (_, users) =>
            {
                var persisted = await users.FindByIdAsync(first.Id);
                Assert.NotNull(persisted);
                persisted.FullName = "Arosha Perera";
                Assert.True((await users.UpdateAsync(persisted)).Succeeded);
            }
        );
        await factory.MutateAsync(
            async (_, users) =>
            {
                var persisted = await users.FindByIdAsync(incomplete.Id);
                Assert.NotNull(persisted);
                persisted.AccountSetup = AccountSetupState.EmailRequired;
                Assert.True((await users.UpdateAsync(persisted)).Succeeded);
            }
        );
        for (var index = 3; index <= 22; index++)
            await CreateUserAsync(factory, $"directory-{index:000}", "WarehouseStaff");

        using var client = await LoginClientAsync(factory, current);
        var pageOne = await client.GetFromJsonAsync<SharedChatContactPageDto>(
            "/api/chat/contacts?username=directory&page=1&pageSize=20"
        );
        var pageTwo = await client.GetFromJsonAsync<SharedChatContactPageDto>(
            "/api/chat/contacts?username=directory&page=2&pageSize=20"
        );
        Assert.NotNull(pageOne);
        Assert.NotNull(pageTwo);
        Assert.Equal(23, pageOne.TotalCount);
        Assert.Equal(20, pageOne.Items.Count);
        Assert.True(pageOne.HasMore);
        Assert.Equal(3, pageTwo.Items.Count);
        Assert.False(pageTwo.HasMore);
        Assert.DoesNotContain(pageOne.Items.Concat(pageTwo.Items), contact => contact.Id == current.UserName);
        Assert.True(
            Assert
                .Single(pageOne.Items.Concat(pageTwo.Items), contact => contact.Id == incomplete.UserName)
                .SetupPending
        );
        Assert.Equal(first.UserName, pageOne.Items[0].Id);
        Assert.Equal(second.UserName, pageOne.Items[1].Id);

        var displayNameMatch = await client.GetFromJsonAsync<SharedChatContactPageDto>(
            "/api/chat/contacts?username=Arosha&page=1&pageSize=20"
        );
        Assert.Contains(displayNameMatch!.Items, contact => contact.Id == first.UserName);
        using var selfConversation = await client.PostAsJsonAsync(
            "/api/chat/conversations",
            new SharedChatStartDirectConversationInput { ContactId = current.UserName! }
        );
        Assert.Equal(HttpStatusCode.NotFound, selfConversation.StatusCode);
    }

    [Fact]
    public async Task Supplier_directory_searches_company_and_uses_company_display_name_without_identity_id()
    {
        using var factory = new AuthenticationFactory();
        var buyer = await CreateUserAsync(factory, "directory-buyer", "PurchasingManager");
        var supplier = await CreateUserAsync(factory, "directory-supplier", "Supplier");
        await factory.MutateAsync(
            async (database, users) =>
            {
                var persisted = await users.FindByIdAsync(supplier.Id);
                Assert.NotNull(persisted);
                persisted.FullName = "Supplier Contact";
                Assert.True((await users.UpdateAsync(persisted)).Succeeded);
                database.SupplierProfiles.Add(
                    new SupplierProfile { UserId = supplier.Id, Company = "Aurevix Trading Ltd." }
                );
                await database.SaveChangesAsync();
            }
        );

        using var client = await LoginClientAsync(factory, buyer);
        var page = await client.GetFromJsonAsync<SharedChatContactPageDto>(
            $"/api/chat/contacts?username={Uri.EscapeDataString("Aurevix Trading")}&page=1&pageSize=20"
        );
        var contact = Assert.Single(page!.Items);
        Assert.Equal(supplier.UserName, contact.Id);
        Assert.NotEqual(supplier.Id, contact.Id);
        Assert.Equal("Aurevix Trading Ltd.", contact.DisplayName);
        Assert.Contains("Supplier", contact.Role);

        using var started = await client.PostAsJsonAsync(
            "/api/chat/conversations",
            new SharedChatStartDirectConversationInput { ContactId = contact.Id }
        );
        var conversation = await started.Content.ReadFromJsonAsync<SharedChatConversationDto>();
        Assert.Equal("Aurevix Trading Ltd.", conversation!.DisplayName);
    }

    [Fact]
    public async Task Clear_chat_is_private_persistent_and_does_not_hide_future_messages()
    {
        using var factory = new AuthenticationFactory();
        var alice = await CreateUserAsync(factory, "clear-alice", "BranchManager");
        var bob = await CreateUserAsync(factory, "clear-bob", "Supplier");
        var outsider = await CreateUserAsync(factory, "clear-outsider", "Admin");
        using var aliceClient = await LoginClientAsync(factory, alice);
        using var bobClient = await LoginClientAsync(factory, bob);
        using var outsiderClient = await LoginClientAsync(factory, outsider);
        using var started = await aliceClient.PostAsJsonAsync(
            "/api/chat/conversations",
            new SharedChatStartDirectConversationInput { ContactId = bob.UserName! }
        );
        Assert.Equal(HttpStatusCode.Created, started.StatusCode);
        var thread = (await started.Content.ReadFromJsonAsync<SharedChatConversationDto>())!;
        var route = $"/api/chat/conversations/{thread.Id}";
        using var first = await bobClient.PostAsJsonAsync(
            $"{route}/messages",
            new { clientMessageId = Guid.NewGuid(), body = "Old message" }
        );
        Assert.Equal(HttpStatusCode.Created, first.StatusCode);

        using var blocked = await outsiderClient.PostAsync($"{route}/clear", null);
        Assert.Equal(HttpStatusCode.NotFound, blocked.StatusCode);
        using var anonymous = factory.NewClient();
        using var unauthorized = await anonymous.PostAsync($"{route}/clear", null);
        Assert.Equal(HttpStatusCode.Unauthorized, unauthorized.StatusCode);
        using var cleared = await aliceClient.PostAsync($"{route}/clear", null);
        Assert.Equal(HttpStatusCode.OK, cleared.StatusCode);
        Assert.Equal(1L, (await cleared.Content.ReadFromJsonAsync<SharedChatClearResult>())!.ClearedThroughSequence);

        // Fresh authenticated session must not resurrect cleared history or its preview.
        using var freshAlice = await LoginClientAsync(factory, alice);
        var inbox = await freshAlice.GetFromJsonAsync<List<SharedChatConversationDto>>("/api/chat/conversations");
        var summary = Assert.Single(inbox!);
        Assert.Equal(0, summary.UnreadCount);
        Assert.Null(summary.LastMessagePreview);
        Assert.Equal(1L, summary.ClearedThroughSequence);
        foreach (var query in new[] { "", "?afterSequence=0", "?beforeSequence=100" })
        {
            var page = await freshAlice.GetFromJsonAsync<SharedChatMessagePageDto>($"{route}/messages{query}");
            Assert.Empty(page!.Messages);
            Assert.False(page.HasMore);
        }
        var peerHistory = await bobClient.GetFromJsonAsync<SharedChatMessagePageDto>($"{route}/messages");
        Assert.Equal("Old message", Assert.Single(peerHistory!.Messages).Body);

        using var next = await bobClient.PostAsJsonAsync(
            $"{route}/messages",
            new { clientMessageId = Guid.NewGuid(), body = "New message" }
        );
        Assert.Equal(HttpStatusCode.Created, next.StatusCode);
        var newMessages = await freshAlice.GetFromJsonAsync<SharedChatMessagePageDto>($"{route}/messages");
        Assert.Equal("New message", Assert.Single(newMessages!.Messages).Body);
        var allPeerMessages = await bobClient.GetFromJsonAsync<SharedChatMessagePageDto>($"{route}/messages");
        Assert.Equal(2, allPeerMessages!.Messages.Count);
    }

    [Fact]
    public async Task Newly_provisioned_user_is_discoverable_and_can_receive_messages_before_setup()
    {
        using var factory = new AuthenticationFactory();
        var sender = await CreateUserAsync(factory, "new-discovery-sender", "WarehouseStaff");
        using var senderClient = await LoginClientAsync(factory, sender);
        var empty = await senderClient.GetFromJsonAsync<SharedChatContactPageDto>(
            "/api/chat/contacts?username=new-discovery-recipient"
        );
        Assert.Empty(empty!.Items);

        var recipient = await CreateUserAsync(factory, "new-discovery-recipient", "Supplier");
        await factory.MutateAsync(
            async (_, users) =>
            {
                var persisted = await users.FindByIdAsync(recipient.Id);
                Assert.NotNull(persisted);
                persisted.AccountSetup = AccountSetupState.EmailRequired;
                Assert.True((await users.UpdateAsync(persisted)).Succeeded);
            }
        );
        var found = await senderClient.GetFromJsonAsync<SharedChatContactPageDto>(
            "/api/chat/contacts?username=%40NEW-DISCOVERY-RECIPIENT"
        );
        var contact = Assert.Single(found!.Items);
        Assert.Equal(recipient.UserName, contact.Username);
        Assert.True(contact.SetupPending);
        using var started = await senderClient.PostAsJsonAsync(
            "/api/chat/conversations",
            new SharedChatStartDirectConversationInput { ContactId = "@NEW-DISCOVERY-RECIPIENT" }
        );
        Assert.Equal(HttpStatusCode.Created, started.StatusCode);
        var conversation = (await started.Content.ReadFromJsonAsync<SharedChatConversationDto>())!;
        Assert.True(conversation.SetupPending);
        using var repeated = await senderClient.PostAsJsonAsync(
            "/api/chat/conversations",
            new SharedChatStartDirectConversationInput { ContactId = recipient.UserName! }
        );
        Assert.Equal(HttpStatusCode.OK, repeated.StatusCode);
        Assert.Equal(conversation.Id, (await repeated.Content.ReadFromJsonAsync<SharedChatConversationDto>())!.Id);
        using var sent = await senderClient.PostAsJsonAsync(
            $"/api/chat/conversations/{conversation.Id}/messages",
            new { clientMessageId = Guid.NewGuid(), body = "Welcome to AUREVIX" }
        );
        Assert.Equal(HttpStatusCode.Created, sent.StatusCode);

        using var setupClient = await LoginClientAsync(factory, recipient);
        using var denied = await setupClient.GetAsync($"/api/chat/conversations/{conversation.Id}/messages");
        Assert.Equal(HttpStatusCode.Unauthorized, denied.StatusCode);

        await factory.MutateAsync(
            async (_, users) =>
            {
                var persisted = await users.FindByIdAsync(recipient.Id);
                Assert.NotNull(persisted);
                persisted.AccountSetup = AccountSetupState.Complete;
                Assert.True((await users.UpdateAsync(persisted)).Succeeded);
            }
        );
        using var recipientClient = await LoginClientAsync(factory, recipient);
        var inbox = await recipientClient.GetFromJsonAsync<List<SharedChatConversationDto>>("/api/chat/conversations");
        Assert.Equal(conversation.Id, Assert.Single(inbox!).Id);
        var messages = await recipientClient.GetFromJsonAsync<SharedChatMessagePageDto>(
            $"/api/chat/conversations/{conversation.Id}/messages"
        );
        Assert.Equal("Welcome to AUREVIX", Assert.Single(messages!.Messages).Body);
        var refreshed = await senderClient.GetFromJsonAsync<SharedChatContactPageDto>(
            "/api/chat/contacts?username=new-discovery-recipient"
        );
        Assert.False(Assert.Single(refreshed!.Items).SetupPending);
    }

    [Fact]
    public async Task Branch_users_in_different_locations_can_message_each_other()
    {
        using var factory = new AuthenticationFactory();
        var sender = await CreateUserAsync(factory, "branch-a-chat", "BranchManager");
        var recipient = await CreateUserAsync(factory, "branch-b-chat", "BranchStaff");
        await factory.MutateAsync(
            async (database, _) =>
            {
                var first = new Location
                {
                    Code = "BR-CHAT-A",
                    NormalizedCode = "BR-CHAT-A",
                    Name = "Branch A",
                    NormalizedName = "BRANCH A",
                    Type = "Branch",
                    Status = "Active",
                };
                var second = new Location
                {
                    Code = "BR-CHAT-B",
                    NormalizedCode = "BR-CHAT-B",
                    Name = "Branch B",
                    NormalizedName = "BRANCH B",
                    Type = "Branch",
                    Status = "Active",
                };
                database.Locations.AddRange(first, second);
                database.BranchMembers.AddRange(
                    new BranchMember { UserId = sender.Id, Location = first },
                    new BranchMember { UserId = recipient.Id, Location = second }
                );
                await database.SaveChangesAsync();
            }
        );
        using var senderClient = await LoginClientAsync(factory, sender);
        using var recipientClient = await LoginClientAsync(factory, recipient);

        var contacts = await senderClient.GetFromJsonAsync<SharedChatContactPageDto>(
            "/api/chat/contacts?username=branch-b-chat&page=1&pageSize=20"
        );
        Assert.Contains(contacts!.Items, contact => contact.Id == recipient.UserName);
        using var started = await senderClient.PostAsJsonAsync(
            "/api/chat/conversations",
            new SharedChatStartDirectConversationInput { ContactId = recipient.UserName! }
        );
        Assert.Equal(HttpStatusCode.Created, started.StatusCode);
        var conversation = (await started.Content.ReadFromJsonAsync<SharedChatConversationDto>())!;
        using var sent = await recipientClient.PostAsJsonAsync(
            $"/api/chat/conversations/{conversation.Id}/messages",
            new { clientMessageId = Guid.NewGuid(), body = "Across locations" }
        );
        Assert.Equal(HttpStatusCode.Created, sent.StatusCode);
    }

    [Fact]
    public async Task Deactivated_participant_cannot_use_chat_and_active_peer_cannot_send_to_them()
    {
        using var factory = new AuthenticationFactory();
        var deactivated = await CreateUserAsync(factory, "chat-deactivated", "Admin");
        var active = await CreateUserAsync(factory, "chat-active", "Supplier");
        using var inactiveClient = await LoginClientAsync(factory, deactivated);
        using var activeClient = await LoginClientAsync(factory, active);
        using var started = await inactiveClient.PostAsJsonAsync(
            "/api/chat/conversations",
            new SharedChatStartDirectConversationInput { ContactId = active.UserName! }
        );
        Assert.Equal(HttpStatusCode.Created, started.StatusCode);
        var conversation = (await started.Content.ReadFromJsonAsync<SharedChatConversationDto>())!;

        await factory.MutateAsync(
            async (_, users) =>
            {
                var persisted = await users.FindByIdAsync(deactivated.Id);
                Assert.NotNull(persisted);
                persisted.IsActive = false;
                Assert.True((await users.UpdateAsync(persisted)).Succeeded);
            }
        );

        using var inactiveRead = await inactiveClient.GetAsync("/api/chat/conversations");
        Assert.Equal(HttpStatusCode.Unauthorized, inactiveRead.StatusCode);
        using var messageToInactive = await activeClient.PostAsJsonAsync(
            $"/api/chat/conversations/{conversation.Id}/messages",
            new { clientMessageId = Guid.NewGuid(), body = "Account is inactive" }
        );
        Assert.Equal(HttpStatusCode.NotFound, messageToInactive.StatusCode);
    }

    [PostgresFact]
    public async Task Direct_conversation_creation_is_safe_under_concurrent_retries()
    {
        using var factory = new AuthenticationFactory(postgres: true);
        var alice = await CreateUserAsync(factory, "purchaser-concurrent-a", "PurchasingManager");
        var bob = await CreateUserAsync(factory, "purchaser-concurrent-b", "PurchasingManager");
        using var aliceClient = await LoginClientAsync(factory, alice);
        using var bobClient = await LoginClientAsync(factory, bob);

        var attempts = await Task.WhenAll(
            aliceClient.PostAsJsonAsync(
                "/api/chat/conversations",
                new SharedChatStartDirectConversationInput { ContactId = bob.UserName! }
            ),
            bobClient.PostAsJsonAsync(
                "/api/chat/conversations",
                new SharedChatStartDirectConversationInput { ContactId = alice.UserName! }
            )
        );
        try
        {
            Assert.All(attempts, response =>
                Assert.True(response.StatusCode is HttpStatusCode.Created or HttpStatusCode.OK)
            );
            var conversationIds = await Task.WhenAll(
                attempts.Select(async response =>
                    (await response.Content.ReadFromJsonAsync<SharedChatConversationDto>())!.Id
                )
            );
            Assert.Equal(conversationIds[0], conversationIds[1]);
        }
        finally
        {
            foreach (var response in attempts)
                response.Dispose();
        }
    }

    private static async Task<ApplicationUser> CreateUserAsync(
        AuthenticationFactory factory,
        string username,
        string role
    )
    {
        ApplicationUser? createdUser = null;
        await factory.MutateAsync(
            async (_, manager) =>
            {
                createdUser = new ApplicationUser
                {
                    UserName = username,
                    FullName = username,
                    IsActive = true,
                };
                var result = await manager.CreateAsync(createdUser, factory.Password);
                Assert.True(result.Succeeded, string.Join(" | ", result.Errors.Select(error => error.Code)));
                Assert.True((await manager.AddToRoleAsync(createdUser, role)).Succeeded);
            }
        );
        return createdUser!;
    }

    private static async Task<HttpClient> LoginClientAsync(AuthenticationFactory factory, ApplicationUser user)
    {
        var client = factory.NewClient();
        var session = await factory.LoginAsync(client, user);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", session.AccessToken);
        return client;
    }
}

public sealed class ChatBrowserFactAttribute : FactAttribute
{
    public ChatBrowserFactAttribute()
    {
        if (
            string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("AUREVIX_TEST_POSTGRES_CONNECTION"))
            || string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("AUREVIX_CHAT_BROWSER_DIRECTORY"))
        )
            Skip =
                "Set the disposable PostgreSQL connection and built REAL frontend directory to run chat browser verification.";
    }
}

public sealed class SqliteChatBrowserFactAttribute : FactAttribute
{
    public SqliteChatBrowserFactAttribute()
    {
        if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("AUREVIX_CHAT_BROWSER_DIRECTORY")))
            Skip = "Set the built REAL frontend directory to run isolated SQLite chat browser verification.";
    }
}
