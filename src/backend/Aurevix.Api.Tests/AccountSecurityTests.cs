using System.Net;
using System.Net.Http.Json;
using System.Text.RegularExpressions;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class AccountSecurityTests
{
    private const string Login = "/api/auth/login",
        Me = "/api/auth/me",
        Setup = "/api/auth/setup/password";
    private const string Send = "/api/auth/email-verification/send",
        Verify = "/api/auth/email-verification/verify";
    private const string MeEmail = "/api/auth/email-verification/me";
    private const string Request = "/api/auth/forgot-password/request",
        Reset = "/api/auth/forgot-password/reset";
    private const string Email = "account@example.test";

    private sealed class Inbox : IAurevixEmailSender
    {
        public List<string> Codes { get; } = [];
        public bool Fail { get; set; }
        public string? Recipient { get; private set; }

        public Task SendAsync(string email, string name, string subject, string body, CancellationToken ct)
        {
            Recipient = email;
            Codes.Add(Regex.Match(body, @"\b[0-9]{6}\b").Value);
            if (Fail)
                throw new InvalidOperationException();
            return Task.CompletedTask;
        }
    }

    private static async Task<ApplicationUser> Seed(
        AuthenticationFactory factory,
        string role = "Supplier",
        AccountSetupState step = AccountSetupState.Complete,
        string? email = Email
    )
    {
        var created = await factory.CreateUserAsync(role);
        await factory.MutateAsync(
            async (_, users) =>
            {
                var user = (await users.FindByIdAsync(created.Id))!;
                user.Email = email;
                user.EmailConfirmed = step == AccountSetupState.Complete && email is not null;
                user.AccountSetup = step;
                Assert.True((await users.UpdateAsync(user)).Succeeded);
            }
        );
        return created;
    }

    private static void Use(HttpClient client, LoginResponse session) =>
        client.DefaultRequestHeaders.Authorization = new("Bearer", session.AccessToken);

    private static async Task<LoginResponse> Continue(HttpResponseMessage response)
    {
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<LoginResponse>())!;
    }

    private static async Task Denied(HttpClient client)
    {
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(Me)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/admin/users")).StatusCode);
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await client.PostAsJsonAsync("/api/auth/change-password", new { })).StatusCode
        );
    }

    [Theory]
    [InlineData("Admin")]
    [InlineData("BranchManager")]
    [InlineData("BranchStaff")]
    [InlineData("PurchasingManager")]
    [InlineData("WarehouseManager")]
    [InlineData("WarehouseStaff")]
    [InlineData("Supplier")]
    public async Task Existing_account_without_email_can_register_verify_and_recover(string role)
    {
        var inbox = new Inbox();
        using var factory = new AuthenticationFactory { Mailbox = inbox };
        using var client = factory.NewClient();
        var user = await Seed(factory, role, email: null);
        var original = await factory.LoginAsync(client, user);
        Use(client, original);

        var initial = await client.GetFromJsonAsync<EmailVerificationStatus>(MeEmail);
        Assert.NotNull(initial);
        Assert.Null(initial.MaskedEmail);
        Assert.False(initial.EmailRegistered);
        Assert.False(initial.EmailConfirmed);

        // Password recovery must not send to an unverified or missing address.
        var beforeVerification = await client.PostAsJsonAsync(Request, new { email = Email });
        beforeVerification.EnsureSuccessStatusCode();
        Assert.Empty(inbox.Codes);

        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync(MeEmail + "/send", new { })).StatusCode);

        var sent = await client.PostAsJsonAsync(MeEmail + "/send", new { email = Email });
        sent.EnsureSuccessStatusCode();
        var sentReply = await sent.Content.ReadFromJsonAsync<EmailVerificationCodeResponse>();
        Assert.NotNull(sentReply);
        Assert.Contains("***@", sentReply.MaskedEmail);
        Assert.Equal(Email, inbox.Recipient);
        var code = Assert.Single(inbox.Codes);
        Assert.Equal(6, code.Length);

        var pending = await client.GetFromJsonAsync<EmailVerificationStatus>(MeEmail);
        Assert.NotNull(pending);
        Assert.False(pending.EmailRegistered);
        Assert.True(pending.CodePending);
        Assert.Contains("***@", pending.MaskedEmail);

        using (var db = new ApplicationDbContext(factory.DatabaseOptions))
        {
            var stored = await db.Users.SingleAsync(item => item.Id == user.Id);
            Assert.Null(stored.Email);
            Assert.Null(stored.NormalizedEmail);
            Assert.False(stored.EmailConfirmed);
            Assert.Equal(Email.ToUpperInvariant(), (await db.VerificationChallenges.SingleAsync()).NormalizedEmail);
        }

        // A code cannot be redeemed against a different address.
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (await client.PostAsJsonAsync(MeEmail + "/verify", new { email = "other@example.test", code })).StatusCode
        );

        var verifiedResponse = await client.PostAsJsonAsync(MeEmail + "/verify", new { email = Email, code });
        var verified = await Continue(verifiedResponse);
        Assert.Null(verified.SetupStep);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(Me)).StatusCode);
        Use(client, verified);
        Assert.Equal(role, Assert.Single((await client.GetFromJsonAsync<AuthenticatedUser>(Me))!.Roles));

        using (var db = new ApplicationDbContext(factory.DatabaseOptions))
        {
            var stored = await db.Users.SingleAsync(item => item.Id == user.Id);
            Assert.Equal(Email, stored.Email);
            Assert.Equal(Email.ToUpperInvariant(), stored.NormalizedEmail);
            Assert.True(stored.EmailConfirmed);
        }

        // The newly verified address is now eligible for password recovery.
        var recovery = await client.PostAsJsonAsync(Request, new { email = Email });
        recovery.EnsureSuccessStatusCode();
        Assert.Equal(2, inbox.Codes.Count);
        var nextPassword = factory.Password + "2";
        (
            await client.PostAsJsonAsync(
                Reset,
                new
                {
                    email = Email,
                    code = inbox.Codes[1],
                    newPassword = nextPassword,
                    confirmPassword = nextPassword,
                }
            )
        ).EnsureSuccessStatusCode();

        using var login = factory.NewClient();
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (
                await login.PostAsJsonAsync(Login, new { username = user.UserName, password = factory.Password })
            ).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.OK,
            (await login.PostAsJsonAsync(Login, new { username = user.UserName, password = nextPassword })).StatusCode
        );
    }

    [Fact]
    public async Task Self_service_registration_rejects_an_email_owned_by_another_account()
    {
        var inbox = new Inbox();
        using var factory = new AuthenticationFactory { Mailbox = inbox };
        using var client = factory.NewClient();
        await Seed(factory, email: Email);
        var candidate = await Seed(factory, role: "BranchManager", email: null);
        Use(client, await factory.LoginAsync(client, candidate));

        var response = await client.PostAsJsonAsync(MeEmail + "/send", new { email = Email });
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains(EmailVerificationService.EmailAddressUnavailable, await response.Content.ReadAsStringAsync());
        Assert.Empty(inbox.Codes);

        var status = await client.GetFromJsonAsync<EmailVerificationStatus>(MeEmail);
        Assert.NotNull(status);
        Assert.Null(status.MaskedEmail);
        Assert.False(status.EmailRegistered);
    }

    [Fact]
    public async Task Email_claimed_by_another_account_after_code_delivery_cannot_be_verified()
    {
        var inbox = new Inbox();
        using var factory = new AuthenticationFactory { Mailbox = inbox };
        using var client = factory.NewClient();
        var candidate = await Seed(factory, role: "BranchManager", email: null);
        Use(client, await factory.LoginAsync(client, candidate));

        (await client.PostAsJsonAsync(MeEmail + "/send", new { email = Email })).EnsureSuccessStatusCode();
        var code = Assert.Single(inbox.Codes);

        // Simulate an Admin or another registration claiming the address before OTP redemption.
        await Seed(factory, role: "Supplier", email: Email);
        var verify = await client.PostAsJsonAsync(MeEmail + "/verify", new { email = Email, code });
        Assert.Equal(HttpStatusCode.BadRequest, verify.StatusCode);
        Assert.Contains(EmailVerificationService.EmailAddressUnavailable, await verify.Content.ReadAsStringAsync());

        using var db = new ApplicationDbContext(factory.DatabaseOptions);
        var stored = await db.Users.SingleAsync(item => item.Id == candidate.Id);
        Assert.Null(stored.Email);
        Assert.False(stored.EmailConfirmed);
        var challenge = await db.VerificationChallenges.SingleAsync(item => item.UserId == candidate.Id);
        Assert.Null(challenge.ConsumedAtUtc);
    }

    [Fact]
    public async Task Verified_email_cannot_be_replaced_through_self_service_settings()
    {
        var inbox = new Inbox();
        using var factory = new AuthenticationFactory { Mailbox = inbox };
        using var client = factory.NewClient();
        var user = await Seed(factory, email: Email);
        Use(client, await factory.LoginAsync(client, user));

        var response = await client.PostAsJsonAsync(MeEmail + "/send", new { email = "replacement@example.test" });
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains(EmailVerificationService.UnavailableEmail, await response.Content.ReadAsStringAsync());
        Assert.Empty(inbox.Codes);

        var status = await client.GetFromJsonAsync<EmailVerificationStatus>(MeEmail);
        Assert.NotNull(status);
        Assert.True(status.EmailRegistered);
        Assert.True(status.EmailConfirmed);
        Assert.Contains("***@", status.MaskedEmail);
    }

    [Theory]
    [InlineData("Admin")]
    [InlineData("BranchManager")]
    [InlineData("BranchStaff")]
    [InlineData("PurchasingManager")]
    [InlineData("WarehouseManager")]
    [InlineData("WarehouseStaff")]
    [InlineData("Supplier")]
    public async Task Both_steps_gate_every_role_and_rotate_sessions(string role)
    {
        var inbox = new Inbox();
        using var factory = new AuthenticationFactory { Mailbox = inbox };
        using var client = factory.NewClient();
        var user = await Seed(factory, role, AccountSetupState.PasswordRequired);
        var initial = await factory.LoginAsync(client, user);
        Assert.Equal("password", initial.SetupStep);
        Assert.Empty(initial.User.Roles);
        Use(client, initial);
        await Denied(client);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync(Send, new { email = Email })).StatusCode);
        var password = factory.Password + "2";
        Task<HttpResponseMessage> Change(string current, string next, string confirm) =>
            client.PostAsJsonAsync(
                Setup,
                new
                {
                    currentPassword = current,
                    newPassword = next,
                    confirmPassword = confirm,
                }
            );
        Assert.Equal(HttpStatusCode.BadRequest, (await Change("wrong", password, password)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Change(factory.Password, "weak", "weak")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Change(factory.Password, password, "different")).StatusCode);
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (await Change(factory.Password, factory.Password, factory.Password)).StatusCode
        );
        var pending = await Continue(await Change(factory.Password, password, password));
        Assert.Equal("email", pending.SetupStep);
        Assert.Equal("a***@example.test", pending.MaskedEmail);
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await client.PostAsJsonAsync(Send, new { email = Email })).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (
                await client.PostAsJsonAsync(Login, new { username = user.UserName, password = factory.Password })
            ).StatusCode
        );
        var resumed = await Continue(await client.PostAsJsonAsync(Login, new { username = user.UserName, password }));
        Assert.Equal("email", resumed.SetupStep);
        Use(client, resumed);
        await Denied(client);
        var wrong = await client.PostAsJsonAsync(Send, new { email = "other@example.test" });
        Assert.Contains(EmailVerificationService.UnavailableEmail, await wrong.Content.ReadAsStringAsync());
        Assert.Empty(inbox.Codes);
        var sent = await client.PostAsJsonAsync(Send, new { email = Email });
        sent.EnsureSuccessStatusCode();
        Assert.Equal(Email, inbox.Recipient);
        var code = Assert.Single(inbox.Codes);
        Assert.Equal(6, code.Length);
        Assert.DoesNotContain(code, await sent.Content.ReadAsStringAsync());
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (await client.PostAsJsonAsync(Verify, new { email = Email, code = Wrong(code) })).StatusCode
        );
        await Denied(client);
        var verified = await Continue(await client.PostAsJsonAsync(Verify, new { email = Email, code }));
        Assert.Null(verified.SetupStep);
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await client.PostAsJsonAsync(Verify, new { email = Email, code })).StatusCode
        );
        Use(client, verified);
        Assert.Equal(role, Assert.Single((await client.GetFromJsonAsync<AuthenticatedUser>(Me))!.Roles));
        Assert.Equal(
            role == "Admin" ? HttpStatusCode.NoContent : HttpStatusCode.Forbidden,
            (await client.GetAsync("/api/admin/access")).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (await client.PostAsJsonAsync(Verify, new { email = Email, code })).StatusCode
        );
        Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsync("/api/auth/logout", null)).StatusCode);
        await Denied(client);
        using var recovery = factory.NewClient();
        (await recovery.PostAsJsonAsync(Request, new { email = Email })).EnsureSuccessStatusCode();
        Assert.Equal(2, inbox.Codes.Count);
        var reset = factory.Password + "3";
        (
            await recovery.PostAsJsonAsync(
                Reset,
                new
                {
                    email = Email,
                    code = inbox.Codes[1],
                    newPassword = reset,
                    confirmPassword = reset,
                }
            )
        ).EnsureSuccessStatusCode();
        var recovered = await Continue(
            await recovery.PostAsJsonAsync(Login, new { username = user.UserName, password = reset })
        );
        Assert.Equal(role, Assert.Single(recovered.User.Roles));
    }

    private static string Wrong(string code) => code == "123456" ? "654321" : "123456";

    [Fact]
    public async Task Admin_provisions_unconfirmed_accounts_and_correction_invalidates_existing_tokens()
    {
        var inbox = new Inbox();
        using var factory = new AuthenticationFactory { Mailbox = inbox };
        using var admin = factory.NewClient();
        Use(admin, await factory.LoginAsync(admin, await factory.CreateUserAsync()));
        var account = new
        {
            username = "new-supplier",
            fullName = "New Supplier",
            role = "Supplier",
            accountStatus = "Active",
            workEmail = Email,
            temporaryPassword = factory.Password,
            confirmTemporaryPassword = factory.Password,
        };
        var response = await admin.PostAsJsonAsync("/api/admin/users", account);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.Empty(inbox.Codes);
        using var client = factory.NewClient();
        var session = await Continue(
            await client.PostAsJsonAsync(Login, new { account.username, password = factory.Password })
        );
        Assert.Equal("password", session.SetupStep);
        Use(client, session);
        var path = "/api/admin/users/" + session.User.Id;
        var edit = new
        {
            account.fullName,
            workEmail = "new@example.test",
            account.role,
            account.accountStatus,
        };
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PutAsJsonAsync(path, edit)).StatusCode);
        (await admin.PutAsJsonAsync(path, edit)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsync("/api/auth/logout", null)).StatusCode);
        using var db = new ApplicationDbContext(factory.DatabaseOptions);
        var stored = await db.Users.SingleAsync(u => u.Id == session.User.Id);
        Assert.Equal(AccountSetupState.PasswordRequired, stored.AccountSetup);
        Assert.False(stored.EmailConfirmed);
    }

    [Fact]
    public async Task Recovery_rejects_unverified_and_ineligible_accounts_and_never_issues_tickets()
    {
        var inbox = new Inbox();
        using var factory = new AuthenticationFactory { Mailbox = inbox };
        using var client = factory.NewClient();
        var user = await Seed(factory, step: AccountSetupState.EmailRequired);
        var reply = await client.PostAsJsonAsync(Request, new { email = Email });
        Assert.Equal(HttpStatusCode.OK, reply.StatusCode);
        var unknown = await client.PostAsJsonAsync(Request, new { email = "missing@example.test" });
        Assert.Equal(HttpStatusCode.OK, unknown.StatusCode);
        Assert.Equal(RecoveryService.Generic, (await unknown.Content.ReadFromJsonAsync<CodeResponse>())!.Message);
        Assert.Equal(await unknown.Content.ReadAsStringAsync(), await reply.Content.ReadAsStringAsync());
        Assert.Contains("contact your administrator", RecoveryService.Generic);
        await factory.MutateAsync(
            async (_, users) =>
            {
                var account = (await users.FindByIdAsync(user.Id))!;
                account.IsActive = false;
                Assert.True((await users.UpdateAsync(account)).Succeeded);
            }
        );
        var disabled = await client.PostAsJsonAsync(Request, new { email = Email });
        Assert.Equal(await unknown.Content.ReadAsStringAsync(), await disabled.Content.ReadAsStringAsync());
        Assert.Empty(inbox.Codes);
        Assert.Equal(
            HttpStatusCode.NotFound,
            (await client.PostAsJsonAsync("/api/auth/forgot-password/verify", new { })).StatusCode
        );
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Both_code_purposes_enforce_delivery_expiry_cooldown_resend_and_five_attempts(bool recovery)
    {
        var inbox = new Inbox();
        using var factory = new AuthenticationFactory { Mailbox = inbox };
        using var client = factory.NewClient();
        var user = await Seed(factory, step: recovery ? AccountSetupState.Complete : AccountSetupState.EmailRequired);
        if (!recovery)
            Use(client, await factory.LoginAsync(client, user));
        var next = factory.Password + "2";
        Task<HttpResponseMessage> Issue() => client.PostAsJsonAsync(recovery ? Request : Send, new { email = Email });
        Task<HttpResponseMessage> Check(string code) =>
            recovery
                ? client.PostAsJsonAsync(
                    Reset,
                    new
                    {
                        email = Email,
                        code,
                        newPassword = next,
                        confirmPassword = next,
                    }
                )
                : client.PostAsJsonAsync(Verify, new { email = Email, code });
        await Issue();
        var first = Assert.Single(inbox.Codes);
        await Issue();
        Assert.Single(inbox.Codes);
        async Task Age(bool expire)
        {
            using var db = new ApplicationDbContext(factory.DatabaseOptions);
            var current = await db.VerificationChallenges.SingleAsync(c => c.InvalidatedAtUtc == null);
            Assert.Equal(TimeSpan.FromMinutes(10), current.ExpiresAtUtc - current.CreatedAtUtc);
            Assert.NotEqual(first, current.CodeDigest);
            current.CreatedAtUtc = current.CreatedAtUtc.AddMinutes(expire ? -11 : -2);
            current.ExpiresAtUtc = current.CreatedAtUtc.AddMinutes(10);
            await db.SaveChangesAsync();
        }
        await Age(true);
        Assert.Equal(HttpStatusCode.BadRequest, (await Check(first)).StatusCode);
        await Issue();
        var second = inbox.Codes[1];
        await Age(false);
        await Issue();
        var third = inbox.Codes[2];
        if (second != third)
            Assert.Equal(HttpStatusCode.BadRequest, (await Check(second)).StatusCode);
        for (var i = 0; i < 5; i++)
            Assert.Equal(HttpStatusCode.BadRequest, (await Check(Wrong(third))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Check(third)).StatusCode);
        using var db = new ApplicationDbContext(factory.DatabaseOptions);
        Assert.All(await db.VerificationChallenges.ToListAsync(), item => Assert.NotNull(item.InvalidatedAtUtc));
        Assert.Single(await db.VerificationChallenges.Where(c => c.AttemptCount == 5).ToListAsync());
    }

    [Fact]
    public async Task Reset_is_bound_to_account_and_purpose_and_revokes_sessions_and_tickets()
    {
        var inbox = new Inbox();
        using var factory = new AuthenticationFactory { Mailbox = inbox };
        using var client = factory.NewClient();
        var user = await Seed(factory);
        var other = await Seed(factory, email: "other@example.test");
        var before = await factory.LoginAsync(client, user);
        var second = await factory.LoginAsync(client, user);
        using var db = new ApplicationDbContext(factory.DatabaseOptions);
        db.PasswordResetTickets.Add(
            new PasswordResetTicket
            {
                Id = Guid.NewGuid(),
                UserId = user.Id,
                NormalizedEmail = Email.ToUpperInvariant(),
                TicketDigest = new string('A', 64),
                ExpiresAtUtc = DateTimeOffset.UtcNow.AddMinutes(5),
            }
        );
        await db.SaveChangesAsync();
        var reply = await client.PostAsJsonAsync(Request, new { email = Email });
        Assert.Equal(RecoveryService.Generic, (await reply.Content.ReadFromJsonAsync<CodeResponse>())!.Message);
        var code = Assert.Single(inbox.Codes);
        Assert.DoesNotContain(code, await reply.Content.ReadAsStringAsync());
        var next = factory.Password + "next";
        Task<HttpResponseMessage> Attempt(string email, string otp, string password, string confirm) =>
            client.PostAsJsonAsync(
                Reset,
                new
                {
                    email,
                    code = otp,
                    newPassword = password,
                    confirmPassword = confirm,
                }
            );
        Assert.Equal(HttpStatusCode.BadRequest, (await Attempt("other@example.test", code, next, next)).StatusCode);
        Use(client, before);
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (await client.PostAsJsonAsync(Verify, new { email = Email, code })).StatusCode
        );
        Assert.Equal(HttpStatusCode.BadRequest, (await Attempt(Email, code, "weak", "weak")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Attempt(Email, code, next, "mismatch")).StatusCode);
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (await Attempt(Email, code, factory.Password, factory.Password)).StatusCode
        );
        var result = await Attempt(Email, code, next, next);
        result.EnsureSuccessStatusCode();
        Assert.Contains(RecoveryService.Success, await result.Content.ReadAsStringAsync());
        Assert.Equal(HttpStatusCode.BadRequest, (await Attempt(Email, code, next, next)).StatusCode);
        await Denied(client);
        Use(client, second);
        await Denied(client);
        db.ChangeTracker.Clear();
        Assert.NotNull((await db.PasswordResetTickets.SingleAsync()).ConsumedAtUtc);
        Assert.NotNull((await db.VerificationChallenges.SingleAsync()).ConsumedAtUtc);
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (
                await client.PostAsJsonAsync(Login, new { username = user.UserName, password = factory.Password })
            ).StatusCode
        );
        Assert.Null(
            (
                await Continue(await client.PostAsJsonAsync(Login, new { username = user.UserName, password = next }))
            ).SetupStep
        );
        await factory.LoginAsync(client, other);
    }

    [Fact]
    public async Task Failed_delivery_never_creates_a_usable_code_and_hourly_budget_is_persistent()
    {
        var inbox = new Inbox { Fail = true };
        using var factory = new AuthenticationFactory { Mailbox = inbox };
        using var client = factory.NewClient();
        await Seed(factory);
        var next = factory.Password + "2";
        await client.PostAsJsonAsync(Request, new { email = Email });
        using var db = new ApplicationDbContext(factory.DatabaseOptions);
        Assert.Equal("Failed", (await db.VerificationChallenges.AsNoTracking().SingleAsync()).DeliveryStatus);
        var reset = await client.PostAsJsonAsync(
            Reset,
            new
            {
                email = Email,
                code = Assert.Single(inbox.Codes),
                newPassword = next,
                confirmPassword = next,
            }
        );
        Assert.Equal(HttpStatusCode.BadRequest, reset.StatusCode);
        inbox.Fail = false;
        for (var i = 0; i < 5; i++)
        {
            var beforeCooldown = DateTimeOffset.UtcNow.AddMinutes(-2);
            await db.VerificationChallenges.ExecuteUpdateAsync(set =>
                set.SetProperty(c => c.CreatedAtUtc, beforeCooldown)
            );
            (await client.PostAsJsonAsync(Request, new { email = Email })).EnsureSuccessStatusCode();
        }
        Assert.Equal(5, inbox.Codes.Count);
        Assert.Equal(5, await db.VerificationChallenges.CountAsync());
    }

    [Fact]
    public async Task Unknown_email_requests_are_IP_limited()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        for (var i = 0; i < 30; i++)
            Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync(Request, new { email = Email })).StatusCode);
        Assert.Equal(
            HttpStatusCode.TooManyRequests,
            (await client.PostAsJsonAsync(Request, new { email = Email })).StatusCode
        );
    }

    [Fact]
    public async Task Setup_logout_and_admin_account_restrictions_are_enforced()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var admin = await factory.CreateUserAsync();
        Use(client, await factory.LoginAsync(client, admin));
        var request = new
        {
            username = "restricted",
            fullName = "Restricted",
            workEmail = Email,
            accountStatus = "Active",
            role = "Admin",
            temporaryPassword = factory.Password,
            confirmTemporaryPassword = factory.Password,
        };
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/admin/users", request)).StatusCode);
        var inactive = request with { role = "BranchManager", accountStatus = "Inactive" };
        Assert.Equal(HttpStatusCode.Created, (await client.PostAsJsonAsync("/api/admin/users", inactive)).StatusCode);
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await client.PostAsJsonAsync(Login, new { request.username, password = factory.Password })).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.Forbidden,
            (
                await client.PutAsJsonAsync(
                    "/api/admin/users/" + admin.Id,
                    new
                    {
                        inactive.fullName,
                        inactive.workEmail,
                        inactive.accountStatus,
                        inactive.role,
                    }
                )
            ).StatusCode
        );
        var user = await Seed(factory, "BranchStaff", AccountSetupState.EmailRequired, "staff@example.test");
        Use(client, await factory.LoginAsync(client, user));
        Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsync("/api/auth/logout", null)).StatusCode);
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await client.PostAsJsonAsync(Send, new { email = "staff@example.test" })).StatusCode
        );
    }

    [Fact]
    public async Task Valid_code_cannot_be_used_by_another_signed_in_account_or_after_email_correction()
    {
        var inbox = new Inbox();
        using var factory = new AuthenticationFactory { Mailbox = inbox };
        using var client = factory.NewClient();
        var first = await Seed(factory, "BranchManager", AccountSetupState.EmailRequired);
        var second = await Seed(factory, "BranchStaff", AccountSetupState.EmailRequired, "second@example.test");
        var initial = await factory.LoginAsync(client, first);
        Use(client, initial);
        (await client.PostAsJsonAsync(Send, new { email = Email })).EnsureSuccessStatusCode();
        var code = Assert.Single(inbox.Codes);
        Use(client, await factory.LoginAsync(client, second));
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (await client.PostAsJsonAsync(Verify, new { email = Email, code })).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (await client.PostAsJsonAsync(Verify, new { email = "second@example.test", code })).StatusCode
        );
        Use(client, await factory.LoginAsync(client, await factory.CreateUserAsync()));
        (
            await client.PutAsJsonAsync(
                "/api/admin/users/" + first.Id,
                new
                {
                    fullName = "First",
                    role = "BranchManager",
                    accountStatus = "Active",
                    workEmail = "changed@example.test",
                }
            )
        ).EnsureSuccessStatusCode();
        Use(client, initial);
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await client.PostAsJsonAsync(Verify, new { email = Email, code })).StatusCode
        );
        Use(client, await factory.LoginAsync(client, first));
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (await client.PostAsJsonAsync(Verify, new { email = "changed@example.test", code })).StatusCode
        );
        await Denied(client);
    }

    [PostgresFact]
    public async Task PostgreSQL_concurrent_requests_issue_and_consume_only_once()
    {
        var inbox = new Inbox();
        using var factory = new AuthenticationFactory(postgres: true) { Mailbox = inbox };
        using var client = factory.NewClient();
        await Seed(factory);
        await Task.WhenAll(Enumerable.Range(0, 3).Select(_ => client.PostAsJsonAsync(Request, new { email = Email })));
        var code = Assert.Single(inbox.Codes);
        var next = factory.Password + "2";
        var results = await Task.WhenAll(
            Enumerable
                .Range(0, 3)
                .Select(_ =>
                    client.PostAsJsonAsync(
                        Reset,
                        new
                        {
                            email = Email,
                            code,
                            newPassword = next,
                            confirmPassword = next,
                        }
                    )
                )
        );
        Assert.Single(results, r => r.StatusCode == HttpStatusCode.OK);
        Assert.Equal(2, results.Count(r => r.StatusCode == HttpStatusCode.BadRequest));
    }

    private const string MyStatus = "/api/auth/email-verification/me";
    private const string MySend = MyStatus + "/send",
        MyVerify = MyStatus + "/verify";

    private static async Task<ApplicationUser> ExistingUser(
        AuthenticationFactory factory,
        string role = "BranchStaff",
        string email = Email
    )
    {
        var user = await factory.CreateUserAsync(role);
        await factory.MutateAsync(
            async (_, users) =>
            {
                var stored = (await users.FindByIdAsync(user.Id))!;
                stored.Email = email;
                Assert.True((await users.UpdateAsync(stored)).Succeeded);
            }
        );
        return user;
    }

    [Theory]
    [InlineData("Admin")]
    [InlineData("BranchManager")]
    [InlineData("BranchStaff")]
    [InlineData("PurchasingManager")]
    [InlineData("Supplier")]
    [InlineData("WarehouseManager")]
    [InlineData("WarehouseStaff")]
    public async Task Existing_account_can_confirm_its_registered_email_and_keep_its_role(string role)
    {
        var inbox = new Inbox();
        using var factory = new AuthenticationFactory { Mailbox = inbox };
        var user = await ExistingUser(factory, role);
        using var client = factory.NewClient();
        var original = await factory.LoginAsync(client, user);
        Use(client, original);
        var response = await client.GetAsync(MyStatus);
        Assert.True(response.Headers.CacheControl?.NoStore);
        Assert.DoesNotContain(Email, await response.Content.ReadAsStringAsync());
        Assert.Equal(
            new EmailVerificationStatus("a***@example.test", false),
            await response.Content.ReadFromJsonAsync<EmailVerificationStatus>()
        );

        var issued = await client.PostAsJsonAsync(MySend, new { });
        issued.EnsureSuccessStatusCode();
        Assert.Equal(Email, inbox.Recipient);
        var code = Assert.Single(inbox.Codes);
        Assert.DoesNotContain(code, await issued.Content.ReadAsStringAsync());
        var pending = (await client.GetFromJsonAsync<EmailVerificationStatus>(MyStatus))!;
        Assert.True(pending.CodePending);
        Assert.InRange(pending.ResendCooldownSeconds, 1, 60);
        var verified = await Continue(await client.PostAsJsonAsync(MyVerify, new { code }));
        Assert.Equal("Email verified successfully.", verified.Message);
        Assert.Null(verified.SetupStep);
        Assert.Equal(user.Id, verified.User.Id);
        Assert.Equal(role, Assert.Single(verified.User.Roles));
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(MyStatus)).StatusCode);
        Use(client, verified);
        Assert.Equal(
            new EmailVerificationStatus("a***@example.test", true, VerifiedEmail: Email),
            await client.GetFromJsonAsync<EmailVerificationStatus>(MyStatus)
        );
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync(MyVerify, new { code })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync(MySend, new { })).StatusCode);
        Assert.Single(inbox.Codes);
        using var db = new ApplicationDbContext(factory.DatabaseOptions);
        var stored = await db.Users.SingleAsync(u => u.Id == user.Id);
        Assert.Equal(AccountSetupState.Complete, stored.AccountSetup);
        Assert.Equal(Email, stored.Email);
        Assert.True(stored.EmailConfirmed);
        Assert.NotNull((await db.VerificationChallenges.SingleAsync()).ConsumedAtUtc);
        Assert.True(await db.AuditEvents.AnyAsync(e => e.Code == "EmailVerified" && e.ActorUserId == user.Id));
        if (role is "BranchManager" or "BranchStaff")
        {
            client.DefaultRequestHeaders.Authorization = null;
            client.DefaultRequestHeaders.Add("X-Aurevix-Restore", "1");
            var restored = await Continue(await client.PostAsync("/api/auth/branch-session", null));
            Assert.Equal(verified.AccessToken, restored.AccessToken);
        }
    }

    [Theory]
    [InlineData("Dana.Smith@Example.test", "D***@Example.test")]
    [InlineData("DANA.SMITH@EXAMPLE.TEST", "d***@example.test")]
    public async Task Settings_reentry_checks_only_the_current_address_and_keeps_the_stored_recipient(
        string address,
        string mask
    )
    {
        var inbox = new Inbox();
        using var factory = new AuthenticationFactory { Mailbox = inbox };
        using var client = factory.NewClient();
        var user = await ExistingUser(factory, email: address);
        Use(client, await factory.LoginAsync(client, user));
        Assert.Equal(mask, (await client.GetFromJsonAsync<EmailVerificationStatus>(MyStatus))!.MaskedEmail);

        var wrong = await client.PostAsJsonAsync(MySend, new { email = "dana.other@example.test" });
        Assert.Equal(HttpStatusCode.BadRequest, wrong.StatusCode);
        Assert.Contains(EmailVerificationService.EmailMismatch, await wrong.Content.ReadAsStringAsync());
        Assert.Empty(inbox.Codes);

        var sent = await client.PostAsJsonAsync(MySend, new { email = address.ToLowerInvariant() });
        sent.EnsureSuccessStatusCode();
        Assert.Equal(mask, (await sent.Content.ReadFromJsonAsync<EmailVerificationCodeResponse>())!.MaskedEmail);
        Assert.Equal(address, inbox.Recipient);
        var code = Assert.Single(inbox.Codes);
        var bad = await client.PostAsJsonAsync(MyVerify, new { email = "different@example.test", code });
        Assert.Equal(HttpStatusCode.BadRequest, bad.StatusCode);
        Assert.Contains(EmailVerificationService.EmailMismatch, await bad.Content.ReadAsStringAsync());
        Use(
            client,
            await Continue(await client.PostAsJsonAsync(MyVerify, new { email = address.ToLowerInvariant(), code }))
        );
        Assert.Equal(
            new EmailVerificationStatus(mask, true, VerifiedEmail: address),
            await client.GetFromJsonAsync<EmailVerificationStatus>(MyStatus)
        );
        using var db = new ApplicationDbContext(factory.DatabaseOptions);
        Assert.Equal(address, (await db.Users.SingleAsync(u => u.Id == user.Id)).Email);
    }

    [Fact]
    public async Task Pending_address_uses_original_case_then_a_readable_mask_after_reload()
    {
        var inbox = new Inbox();
        using var factory = new AuthenticationFactory { Mailbox = inbox };
        using var client = factory.NewClient();
        Use(client, await factory.LoginAsync(client, await Seed(factory, email: null)));
        const string email = "Dana.Smith@Example.test";
        var send = await client.PostAsJsonAsync(MySend, new { email });
        send.EnsureSuccessStatusCode();
        Assert.Equal(
            "D***@Example.test",
            (await send.Content.ReadFromJsonAsync<EmailVerificationCodeResponse>())!.MaskedEmail
        );
        var pending = await client.GetFromJsonAsync<EmailVerificationStatus>(MyStatus);
        Assert.False(pending!.EmailRegistered);
        Assert.True(pending.CodePending);
        Assert.Equal("d***@example.test", pending.MaskedEmail);
        Use(
            client,
            await Continue(await client.PostAsJsonAsync(MyVerify, new { email, code = Assert.Single(inbox.Codes) }))
        );
        Assert.Equal(
            new EmailVerificationStatus("D***@Example.test", true, VerifiedEmail: email),
            await client.GetFromJsonAsync<EmailVerificationStatus>(MyStatus)
        );
    }

    [Fact]
    public async Task Failed_registration_does_not_show_an_unsent_code_or_enable_recovery()
    {
        var inbox = new Inbox { Fail = true };
        using var factory = new AuthenticationFactory { Mailbox = inbox };
        using var client = factory.NewClient();
        Use(client, await factory.LoginAsync(client, await Seed(factory, email: null)));
        var send = await client.PostAsJsonAsync(MySend, new { email = Email });
        Assert.Equal(HttpStatusCode.ServiceUnavailable, send.StatusCode);
        var status = await client.GetFromJsonAsync<EmailVerificationStatus>(MyStatus);
        Assert.Null(status!.MaskedEmail);
        Assert.False(status.CodePending);
        Assert.InRange(status.ResendCooldownSeconds, 1, 60);
        var verify = await client.PostAsJsonAsync(MyVerify, new { email = Email, code = Assert.Single(inbox.Codes) });
        Assert.Equal(HttpStatusCode.BadRequest, verify.StatusCode);
        (await client.PostAsJsonAsync(Request, new { email = Email })).EnsureSuccessStatusCode();
        Assert.Single(inbox.Codes);
    }

    [Fact]
    public async Task Missing_OTP_secret_returns_unavailable_before_smtp_or_challenge_creation()
    {
        var inbox = new Inbox();
        using var factory = new AuthenticationFactory { Mailbox = inbox, OmitOtpHmacSecret = true };
        using var client = factory.NewClient();
        var user = await Seed(factory, email: null);
        Use(client, await factory.LoginAsync(client, user));

        var response = await client.PostAsJsonAsync(MySend, new { email = Email });

        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
        Assert.Contains("Email delivery is temporarily unavailable.", await response.Content.ReadAsStringAsync());
        Assert.Empty(inbox.Codes);
        using var db = new ApplicationDbContext(factory.DatabaseOptions);
        Assert.Empty(await db.VerificationChallenges.ToListAsync());
        var stored = await db.Users.SingleAsync(item => item.Id == user.Id);
        Assert.Null(stored.Email);
        Assert.False(stored.EmailConfirmed);
    }

    [Fact]
    public async Task Settings_verification_requires_full_sessions_and_rejects_user_or_recipient_overrides()
    {
        var inbox = new Inbox();
        using var factory = new AuthenticationFactory { Mailbox = inbox };
        using var client = factory.NewClient();
        async Task Deny()
        {
            Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(MyStatus)).StatusCode);
            Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync(MySend, new { })).StatusCode);
            Assert.Equal(
                HttpStatusCode.Unauthorized,
                (await client.PostAsJsonAsync(MyVerify, new { code = "123456" })).StatusCode
            );
        }
        await Deny();
        foreach (var step in new[] { AccountSetupState.PasswordRequired, AccountSetupState.EmailRequired })
        {
            var restricted = await Seed(factory, step: step, email: $"{step}@example.test");
            Use(client, await factory.LoginAsync(client, restricted));
            await Deny();
        }
        Use(client, await factory.LoginAsync(client, await factory.CreateUserAsync()));
        Assert.Null((await client.GetFromJsonAsync<EmailVerificationStatus>(MyStatus))!.MaskedEmail);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync(MySend, new { })).StatusCode);
        var first = await ExistingUser(factory);
        var second = await ExistingUser(factory, email: "second@example.test");
        Use(client, await factory.LoginAsync(client, first));
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (await client.PostAsJsonAsync(MySend, new { email = "second@example.test" })).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (await client.PostAsJsonAsync(MySend, new { userId = second.Id })).StatusCode
        );
        Assert.Empty(inbox.Codes);
        (await client.PostAsJsonAsync(MySend, new { })).EnsureSuccessStatusCode();
        var code = Assert.Single(inbox.Codes);
        Use(client, await factory.LoginAsync(client, second));
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (await client.PostAsJsonAsync(MyVerify, new { userId = first.Id, code })).StatusCode
        );
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync(MyVerify, new { code })).StatusCode);
        using var db = new ApplicationDbContext(factory.DatabaseOptions);
        Assert.False(await db.Users.AnyAsync(u => u.EmailConfirmed));
        Assert.Equal(0, (await db.VerificationChallenges.SingleAsync()).AttemptCount);
    }

    [Fact]
    public async Task Settings_codes_enforce_cooldown_expiry_attempts_and_IP_limit()
    {
        var inbox = new Inbox();
        using var factory = new AuthenticationFactory { Mailbox = inbox };
        using var client = factory.NewClient();
        Use(client, await factory.LoginAsync(client, await ExistingUser(factory)));
        Task<HttpResponseMessage> SendCode() => client.PostAsJsonAsync(MySend, new { });
        Task<HttpResponseMessage> Check(string code) => client.PostAsJsonAsync(MyVerify, new { code });
        (await SendCode()).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.TooManyRequests, (await SendCode()).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Check("12345")).StatusCode);
        var first = Assert.Single(inbox.Codes);
        var invalid = await Check(Wrong(first));
        Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);
        Assert.Contains("incorrect", await invalid.Content.ReadAsStringAsync());
        using var db = new ApplicationDbContext(factory.DatabaseOptions);
        var challenge = await db.VerificationChallenges.SingleAsync();
        Assert.Equal(1, challenge.AttemptCount);
        challenge.CreatedAtUtc = DateTimeOffset.UtcNow.AddMinutes(-11);
        challenge.ExpiresAtUtc = DateTimeOffset.UtcNow.AddMinutes(-1);
        await db.SaveChangesAsync();
        var expired = await Check(first);
        Assert.Contains("expired", await expired.Content.ReadAsStringAsync());
        Assert.False((await client.GetFromJsonAsync<EmailVerificationStatus>(MyStatus))!.CodePending);
        (await SendCode()).EnsureSuccessStatusCode();
        var second = inbox.Codes[1];
        for (int i = 0; i < 5; i++)
            Assert.Equal(HttpStatusCode.BadRequest, (await Check(Wrong(second))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Check(second)).StatusCode);
        Assert.False((await client.GetFromJsonAsync<EmailVerificationStatus>(MyStatus))!.EmailConfirmed);
        for (int i = 0; i < 18; i++)
            Assert.Equal(HttpStatusCode.BadRequest, (await Check(second)).StatusCode);
        Assert.Equal(HttpStatusCode.TooManyRequests, (await Check(second)).StatusCode);
    }

    [PostgresFact]
    public async Task PostgreSQL_self_service_confirmation_is_atomic_and_unlocks_recovery()
    {
        var inbox = new Inbox();
        using var factory = new AuthenticationFactory(postgres: true) { Mailbox = inbox };
        var user = await ExistingUser(factory);
        using var client = factory.NewClient();
        (await client.PostAsJsonAsync(Request, new { email = Email })).EnsureSuccessStatusCode();
        Assert.Empty(inbox.Codes);
        Use(client, await factory.LoginAsync(client, user));
        (await client.PostAsJsonAsync(MySend, new { })).EnsureSuccessStatusCode();
        var code = Assert.Single(inbox.Codes);
        var results = await Task.WhenAll(
            Enumerable.Range(0, 3).Select(_ => client.PostAsJsonAsync(MyVerify, new { code }))
        );
        Assert.All(results, r =>
            Assert.True(r.StatusCode is HttpStatusCode.OK or HttpStatusCode.BadRequest or HttpStatusCode.Unauthorized)
        );
        var verified = await Continue(Assert.Single(results, r => r.IsSuccessStatusCode));
        Use(client, verified);
        using var recovery = factory.NewClient();
        (await recovery.PostAsJsonAsync(Request, new { email = Email })).EnsureSuccessStatusCode();
        Assert.Equal(2, inbox.Codes.Count);
        Assert.Equal(Email, inbox.Recipient);
        var next = factory.Password + "next";
        (
            await recovery.PostAsJsonAsync(
                Reset,
                new
                {
                    email = Email,
                    code = inbox.Codes[1],
                    newPassword = next,
                    confirmPassword = next,
                }
            )
        ).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(Me)).StatusCode);
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (
                await recovery.PostAsJsonAsync(Login, new { username = user.UserName, password = factory.Password })
            ).StatusCode
        );
        var signedIn = await Continue(
            await recovery.PostAsJsonAsync(Login, new { username = user.UserName, password = next })
        );
        Assert.Null(signedIn.SetupStep);
        Assert.Equal(user.Id, signedIn.User.Id);
    }
}
