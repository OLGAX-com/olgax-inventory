using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Admin.Access;
using Aurevix.Api.Modules.Admin.MasterData;
using Aurevix.Api.Modules.Purchasing.Orders.Contracts;
using Aurevix.Api.Modules.Purchasing.Preferences;
using Aurevix.Api.Modules.Supplier;
using Aurevix.Api.Shared.Email;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class SupplierPortalTests
{
    private const string Supplier = "/api/supplier";
    private const string Workspace = Supplier + "/workspace";
    private const string Inbox = "/api/purchasing/supplier-portal";

    private static async Task<HttpClient> Login(AuthenticationFactory factory, ApplicationUser user)
    {
        var client = factory.NewClient();
        var login = await factory.LoginAsync(client, user);
        client.DefaultRequestHeaders.Authorization = new("Bearer", login.AccessToken);
        return client;
    }

    private static Task<JsonElement> Read(HttpClient client, string path = Workspace) =>
        client.GetFromJsonAsync<JsonElement>(path);

    [Fact]
    public async Task RoleChecksAndCookieRestorationUseExistingLoginAndRevocation()
    {
        using var f = new AuthenticationFactory();
        using var client = f.NewClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(Workspace)).StatusCode);
        var login = await f.LoginAsync(client, await f.CreateUserAsync("Supplier"));
        Assert.Equal("Supplier", Assert.Single(login.User.Roles));
        const string restore = "/api/auth/supplier-session";
        Assert.False((await client.PostAsync(restore, null)).IsSuccessStatusCode);
        client.DefaultRequestHeaders.Add("X-Aurevix-Restore", "1");
        (await client.PostAsync(restore, null)).EnsureSuccessStatusCode();
        client.DefaultRequestHeaders.Authorization = new("Bearer", login.AccessToken);
        foreach (var path in new[] { "/api/admin/access", "/api/branch/workspace", Inbox })
            Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync(path)).StatusCode);
        (await client.PostAsync("/api/auth/logout", null)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(Workspace)).StatusCode);
        client.DefaultRequestHeaders.Authorization = null;
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsync(restore, null)).StatusCode);
    }

    [Theory]
    [InlineData("Admin")]
    [InlineData("BranchManager")]
    [InlineData("BranchStaff")]
    [InlineData("PurchasingManager")]
    public async Task ExistingRolesCannotAccessSupplierWorkspace(string role)
    {
        using var f = new AuthenticationFactory();
        using var client = await Login(f, await f.CreateUserAsync(role));
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync(Workspace)).StatusCode);
        Assert.Equal(
            HttpStatusCode.Forbidden,
            (await client.PostAsJsonAsync(Supplier + "/messages", new { })).StatusCode
        );
    }

    [Fact]
    public async Task ProfileDraftSubmissionReviewAndChatArePrivateAndVersioned()
    {
        using var f = new AuthenticationFactory();
        var user = await f.CreateUserAsync("Supplier");
        var manager = await f.CreateUserAsync("PurchasingManager");
        var otherSupplier = await f.CreateUserAsync("Supplier");
        await f.MutateAsync(
            async (database, _) =>
            {
                var supplierUser = await database.Users.SingleAsync(item => item.Id == user.Id);
                supplierUser.Email = $"{user.UserName}@example.test";
                supplierUser.NormalizedEmail = supplierUser.Email.ToUpperInvariant();
                supplierUser.EmailConfirmed = true;
                var purchasingUser = await database.Users.SingleAsync(item => item.Id == manager.Id);
                purchasingUser.Email = $"{manager.UserName}@example.test";
                purchasingUser.NormalizedEmail = purchasingUser.Email.ToUpperInvariant();
                purchasingUser.EmailConfirmed = true;
                database.SupplierProfiles.Add(new SupplierProfile { UserId = user.Id, Notifications = true });
                database.PurchasingUserPreferences.Add(
                    new PurchasingUserPreference
                    {
                        Id = Guid.NewGuid(),
                        UserId = manager.Id,
                        NotifyOnSupplierResponses = true,
                        Revision = 1,
                    }
                );
                await database.SaveChangesAsync();
            }
        );
        using var a = await Login(f, user);
        using var b = await Login(f, otherSupplier);
        using var buyer = await Login(f, manager);
        var profile = new
        {
            name = "Contact",
            phone = "",
            company = "Private",
            theme = "dark",
            notifications = true,
            version = 0,
        };
        (await a.PutAsJsonAsync(Supplier + "/profile", profile)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Conflict, (await a.PutAsJsonAsync(Supplier + "/profile", profile)).StatusCode);
        Assert.Equal("Private", (await Read(a)).GetProperty("profile").GetProperty("company").GetString());
        Assert.DoesNotContain("Private", await b.GetStringAsync(Workspace + "?supplierId=" + user.Id));
        var offer = new Offer("Product", "", "Dairy", "Pack", "", "", "Description", "12.50", "1", "5", "", "", "", "");
        const string proposals = Supplier + "/proposals";
        var draft = new ProposalInput(null, 0, manager.Id, false, offer);
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (await a.PostAsJsonAsync(proposals, draft with { Details = offer with { Price = "-1" } })).StatusCode
        );
        (await a.PostAsJsonAsync(proposals, draft)).EnsureSuccessStatusCode();
        Assert.Empty((await Read(buyer, Inbox)).GetProperty("proposals").EnumerateArray());
        var id = (await Read(a)).GetProperty("proposals")[0].GetProperty("id").GetGuid();
        var submit = draft with { Id = id, Version = 1, Submit = true };
        Assert.Equal(HttpStatusCode.NotFound, (await b.PostAsJsonAsync(proposals, submit)).StatusCode);
        (await a.PostAsJsonAsync(proposals, submit)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Conflict, (await a.PostAsJsonAsync(proposals, submit)).StatusCode);
        await f.MutateAsync(
            async (database, _) =>
            {
                var message = await database.EmailOutboxMessages.AsNoTracking().SingleAsync();
                Assert.Equal(EmailRecipientRole.PurchasingManager, message.RecipientRole);
                Assert.Equal(PurchasingEmailEventType.SupplierProposalSubmitted, message.EventType);
                Assert.Equal(manager.Id, message.RecipientUserId);
            }
        );
        (
            await buyer.PostAsJsonAsync(
                $"{Inbox}/proposals/{id}/review",
                new DecisionInput(2, "Revision asked", "Clarify pricing")
            )
        ).EnsureSuccessStatusCode();
        await f.MutateAsync(
            async (database, _) =>
            {
                var messages = await database.EmailOutboxMessages.AsNoTracking().ToListAsync();
                Assert.Equal(2, messages.Count);
                Assert.Contains(messages, message =>
                    message.EventType == PurchasingEmailEventType.SupplierProposalReviewed
                    && message.RecipientUserId == user.Id
                );
            }
        );
        (
            await a.PostAsJsonAsync(Supplier + "/messages", new { contactId = manager.Id, text = "Private reply" })
        ).EnsureSuccessStatusCode();
        (
            await buyer.PostAsJsonAsync(Inbox + "/messages", new { contactId = user.Id, text = "Buyer reply" })
        ).EnsureSuccessStatusCode();
        await f.MutateAsync(
            async (database, _) =>
            {
                Assert.Equal(2, await database.EmailOutboxMessages.CountAsync());
            }
        );
        (await a.PostAsync($"{Supplier}/messages/{manager.Id}/read", null)).EnsureSuccessStatusCode();
        var evt = (await Read(a))
            .GetProperty("events")
            .EnumerateArray()
            .Single(e => e.GetProperty("text").GetString() == "Buyer reply");
        Assert.True(evt.GetProperty("read").GetBoolean());
        var dismiss = $"{Supplier}/notifications/{evt.GetProperty("id").GetGuid()}/dismiss";
        Assert.Equal(HttpStatusCode.NotFound, (await b.PostAsync(dismiss, null)).StatusCode);
        (await a.PostAsync(dismiss, null)).EnsureSuccessStatusCode();
        Assert.Empty((await Read(b)).GetProperty("events").EnumerateArray());
        Assert.Empty((await Read(b)).GetProperty("proposals").EnumerateArray());
    }

    [Fact]
    public async Task StructuredProposalLinesRetainCanonicalSkuSupplierAndReviewWithoutCreatingOrdersOrStock()
    {
        using var factory = new AuthenticationFactory();
        var supplier = await factory.CreateUserAsync("Supplier");
        var otherSupplier = await factory.CreateUserAsync("Supplier");
        var buyer = await factory.CreateUserAsync("PurchasingManager");
        using var seller = await Login(factory, supplier);
        using var other = await Login(factory, otherSupplier);
        using var purchasing = await Login(factory, buyer);

        var firstSkuId = Guid.NewGuid();
        var secondSkuId = Guid.NewGuid();
        var variantId = Guid.NewGuid();
        await factory.MutateAsync(
            async (database, _) =>
            {
                var category = new Category
                {
                    Id = Guid.NewGuid(),
                    Name = "Proposal Category",
                    NormalizedName = "PROPOSAL CATEGORY",
                    Code = "PROPOSAL",
                    NormalizedCode = "PROPOSAL",
                };
                var unit = new Unit
                {
                    Id = Guid.NewGuid(),
                    Name = "Each",
                    NormalizedName = "EACH",
                    Code = "EA",
                    NormalizedCode = "EA",
                };
                var product = new Product
                {
                    Id = Guid.NewGuid(),
                    Name = "Proposal Product",
                    CategoryId = category.Id,
                    Category = category,
                    BaseUnitId = unit.Id,
                    BaseUnit = unit,
                };
                var variant = new ProductVariant
                {
                    Id = variantId,
                    ProductId = product.Id,
                    Size = "500 g",
                    NormalizedSize = "500 G",
                    Barcode = "PROPOSAL-BARCODE",
                };
                var now = DateTimeOffset.UtcNow;
                var existingOffer = new SupplierOffer
                {
                    SupplierId = supplier.Id,
                    ProductSkuId = firstSkuId,
                    CurrencyCode = "LKR",
                    UnitPrice = 12.50m,
                    AvailableQuantity = 8.250m,
                    Status = "Active",
                    Version = 1,
                    CreatedAtUtc = now,
                    UpdatedAtUtc = now,
                };
                existingOffer.Revisions.Add(
                    new SupplierOfferRevision
                    {
                        SupplierOfferId = existingOffer.Id,
                        Revision = 1,
                        ProductSkuId = firstSkuId,
                        SkuSnapshot = "PROP-VARIANT-500",
                        ProductNameSnapshot = product.Name,
                        UnitNameSnapshot = unit.Name,
                        CurrencyCode = "LKR",
                        UnitPrice = 12.50m,
                        AvailableQuantity = 8.250m,
                        Status = "Active",
                        ActorId = supplier.Id,
                        ChangedAtUtc = now,
                    }
                );
                database.AddRange(
                    category,
                    unit,
                    product,
                    variant,
                    new ProductSku
                    {
                        Id = firstSkuId,
                        ProductId = product.Id,
                        VariantId = variantId,
                        Sku = "PROP-VARIANT-500",
                        NormalizedSku = "PROP-VARIANT-500",
                    },
                    new ProductSku
                    {
                        Id = secondSkuId,
                        ProductId = product.Id,
                        Sku = "PROP-BASE",
                        NormalizedSku = "PROP-BASE",
                    },
                    existingOffer
                );
                await database.SaveChangesAsync();
            }
        );

        var details = new Offer(
            "",
            "",
            "",
            "",
            "",
            "",
            "",
            "",
            "",
            "",
            "",
            "",
            "",
            "Please review these catalogue lines."
        );
        var catalogue = await seller.GetFromJsonAsync<JsonElement>(Supplier + "/offers/products");
        Assert.Equal(
            variantId,
            catalogue
                .EnumerateArray()
                .Single(item => item.GetProperty("productSkuId").GetGuid() == firstSkuId)
                .GetProperty("variantId")
                .GetGuid()
        );
        var lines = new[]
        {
            new SupplierProposalLineInput(firstSkuId, 10, 12.50m, 2, 8.250m),
            new SupplierProposalLineInput(secondSkuId, 3, 5m, 1, null),
        };
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (
                await seller.PostAsJsonAsync(
                    Supplier + "/proposals",
                    new ProposalInput(
                        null,
                        0,
                        buyer.Id,
                        false,
                        details,
                        [lines[0] with { ProductSkuId = Guid.NewGuid() }]
                    )
                )
            ).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (
                await seller.PostAsJsonAsync(
                    Supplier + "/proposals",
                    new ProposalInput(null, 0, buyer.Id, false, details, [lines[0] with { ProposedOrderQuantity = 0 }])
                )
            ).StatusCode
        );

        var draftResponse = await seller.PostAsJsonAsync(
            Supplier + "/proposals",
            new ProposalInput(null, 0, buyer.Id, false, details, lines)
        );
        Assert.True(draftResponse.IsSuccessStatusCode, await draftResponse.Content.ReadAsStringAsync());
        var draft = (await Read(seller)).GetProperty("proposals").EnumerateArray().Single();
        var proposalId = draft.GetProperty("id").GetGuid();
        Assert.Equal("Draft", draft.GetProperty("status").GetString());
        Assert.Equal(2, draft.GetProperty("lines").GetArrayLength());
        Assert.Equal(
            variantId,
            draft
                .GetProperty("lines")
                .EnumerateArray()
                .Single(line => line.GetProperty("productSkuId").GetGuid() == firstSkuId)
                .GetProperty("variantId")
                .GetGuid()
        );
        Assert.Empty((await Read(purchasing, Inbox)).GetProperty("proposals").EnumerateArray());

        var deniedUpdate = await other.PostAsJsonAsync(
            Supplier + "/proposals",
            new ProposalInput(proposalId, 1, buyer.Id, true, details, lines)
        );
        Assert.Equal(HttpStatusCode.NotFound, deniedUpdate.StatusCode);
        var submit = await seller.PostAsJsonAsync(
            Supplier + "/proposals",
            new ProposalInput(proposalId, 1, buyer.Id, true, details, lines)
        );
        Assert.True(submit.IsSuccessStatusCode, await submit.Content.ReadAsStringAsync());
        var buyerView = (await Read(purchasing, Inbox)).GetProperty("proposals").EnumerateArray().Single();
        Assert.Equal(supplier.Id, buyerView.GetProperty("contactId").GetString());
        var buyerLine = buyerView
            .GetProperty("lines")
            .EnumerateArray()
            .Single(line => line.GetProperty("productSkuId").GetGuid() == firstSkuId);
        Assert.Equal(10, buyerLine.GetProperty("proposedOrderQuantity").GetInt32());
        Assert.Equal(8.25m, buyerLine.GetProperty("availableQuantity").GetDecimal());

        var askRevision = await purchasing.PostAsJsonAsync(
            $"{Inbox}/proposals/{proposalId}/review",
            new DecisionInput(2, "Revision asked", "Adjust the first line quantity.")
        );
        Assert.True(askRevision.IsSuccessStatusCode, await askRevision.Content.ReadAsStringAsync());
        var revisedLines = new[] { lines[0] with { ProposedOrderQuantity = 8 }, lines[1] };
        var revision = await seller.PostAsJsonAsync(
            Supplier + "/proposals",
            new ProposalInput(proposalId, 3, buyer.Id, true, details, revisedLines)
        );
        Assert.True(revision.IsSuccessStatusCode, await revision.Content.ReadAsStringAsync());
        var approve = await purchasing.PostAsJsonAsync(
            $"{Inbox}/proposals/{proposalId}/review",
            new DecisionInput(4, "Approved", "Reviewed canonical product lines.")
        );
        Assert.True(approve.IsSuccessStatusCode, await approve.Content.ReadAsStringAsync());

        await factory.MutateAsync(
            async (database, _) =>
            {
                var stored = await database
                    .SupplierProposals.Include(item => item.Lines)
                    .SingleAsync(item => item.Id == proposalId);
                Assert.Equal(supplier.Id, stored.SupplierId);
                Assert.Equal(5, stored.Version);
                Assert.Equal("Approved", stored.Status);
                Assert.Equal(2, stored.Lines.Count);
                Assert.Equal(
                    firstSkuId,
                    stored.Lines.Single(line => line.SkuSnapshot == "PROP-VARIANT-500").ProductSkuId
                );
                Assert.Equal(
                    8,
                    stored.Lines.Single(line => line.SkuSnapshot == "PROP-VARIANT-500").ProposedOrderQuantity
                );
                Assert.Equal(0, await database.PurchaseOrders.CountAsync());
                Assert.Equal(0, await database.WarehouseGoodsReceipts.CountAsync());
                Assert.Equal(0, await database.WarehouseStockItems.CountAsync());
                var existingOffer = await database
                    .SupplierOffers.Include(offer => offer.Revisions)
                    .SingleAsync(offer => offer.SupplierId == supplier.Id);
                Assert.Equal(12.50m, existingOffer.UnitPrice);
                Assert.Equal(8.250m, existingOffer.AvailableQuantity);
                Assert.Single(existingOffer.Revisions);
            }
        );
        Assert.Equal(
            2,
            (await Read(seller))
                .GetProperty("proposals")
                .EnumerateArray()
                .Single()
                .GetProperty("lines")
                .GetArrayLength()
        );
    }

    [Fact]
    public async Task SerializedLegacyAndStructuredProposalDetailsLoadForBothSuppliersAndPurchasing()
    {
        using var factory = new AuthenticationFactory();
        var supplierA = await factory.CreateUserAsync("Supplier");
        var supplierB = await factory.CreateUserAsync("Supplier");
        var buyer = await factory.CreateUserAsync("PurchasingManager");
        var skuId = Guid.NewGuid();
        await factory.MutateAsync(
            async (database, _) =>
            {
                var category = new Category
                {
                    Id = Guid.NewGuid(),
                    Name = "Preview Proposal Category",
                    NormalizedName = "PREVIEW PROPOSAL CATEGORY",
                    Code = "PREVIEW-PROP",
                    NormalizedCode = "PREVIEW-PROP",
                };
                var unit = new Unit
                {
                    Id = Guid.NewGuid(),
                    Name = "Each",
                    NormalizedName = "EACH",
                    Code = "EA",
                    NormalizedCode = "EA",
                };
                var product = new Product
                {
                    Id = Guid.NewGuid(),
                    Name = "Preview Proposal Product",
                    CategoryId = category.Id,
                    Category = category,
                    BaseUnitId = unit.Id,
                    BaseUnit = unit,
                };
                var sku = new ProductSku
                {
                    Id = skuId,
                    ProductId = product.Id,
                    Sku = "PREVIEW-PROPOSAL",
                    NormalizedSku = "PREVIEW-PROPOSAL",
                };
                var now = DateTimeOffset.UtcNow;
                var offer = new Offer(
                    product.Name,
                    sku.Sku,
                    category.Name,
                    unit.Name,
                    "Preview Works",
                    "Sri Lanka",
                    "Synthetic proposal details",
                    "125.00",
                    "5",
                    "200",
                    "14 days",
                    "Dry storage",
                    "30 days",
                    "Test fixture"
                );
                database.AddRange(
                    category,
                    unit,
                    product,
                    sku,
                    new SupplierProposal
                    {
                        SupplierId = supplierA.Id,
                        BuyerId = buyer.Id,
                        Details = SupplierPortalService.Serialize(offer),
                        Status = "Pending review",
                        UpdatedAt = now,
                        Version = 1,
                    },
                    new SupplierProposal
                    {
                        SupplierId = supplierB.Id,
                        BuyerId = buyer.Id,
                        Details = SupplierPortalService.Serialize(offer with { Name = "Structured preview proposal" }),
                        Status = "Pending review",
                        UpdatedAt = now,
                        Version = 1,
                        Lines =
                        [
                            new SupplierProposalLine
                            {
                                ProductSkuId = sku.Id,
                                SkuSnapshot = sku.Sku,
                                ProductNameSnapshot = product.Name,
                                UnitNameSnapshot = unit.Name,
                                ProposedOrderQuantity = 24,
                                UnitPrice = 125m,
                                MinimumOrderQuantity = 5,
                                AvailableQuantity = 200m,
                            },
                        ],
                    }
                );
                await database.SaveChangesAsync();
            }
        );

        using var sellerA = await Login(factory, supplierA);
        using var sellerB = await Login(factory, supplierB);
        using var purchasing = await Login(factory, buyer);
        using var supplierAResponse = await sellerA.GetAsync(Workspace);
        using var supplierBResponse = await sellerB.GetAsync(Workspace);
        Assert.Equal(HttpStatusCode.OK, supplierAResponse.StatusCode);
        Assert.Equal(HttpStatusCode.OK, supplierBResponse.StatusCode);
        var supplierAWorkspace = (await supplierAResponse.Content.ReadFromJsonAsync<JsonElement>())
            .GetProperty("proposals")
            .EnumerateArray()
            .Single();
        var supplierBWorkspace = (await supplierBResponse.Content.ReadFromJsonAsync<JsonElement>())
            .GetProperty("proposals")
            .EnumerateArray()
            .Single();
        Assert.Equal(
            "Preview Proposal Product",
            supplierAWorkspace.GetProperty("details").GetProperty("name").GetString()
        );
        Assert.Equal(
            "Structured preview proposal",
            supplierBWorkspace.GetProperty("details").GetProperty("name").GetString()
        );
        Assert.Equal(0, supplierAWorkspace.GetProperty("lines").GetArrayLength());
        Assert.Single(supplierBWorkspace.GetProperty("lines").EnumerateArray());

        using var purchasingResponse = await purchasing.GetAsync(Inbox);
        Assert.Equal(HttpStatusCode.OK, purchasingResponse.StatusCode);
        var purchasingProposals = (await purchasingResponse.Content.ReadFromJsonAsync<JsonElement>())
            .GetProperty("proposals")
            .EnumerateArray()
            .ToArray();
        Assert.Equal(2, purchasingProposals.Length);
        Assert.All(purchasingProposals, proposal =>
            Assert.True(proposal.GetProperty("details").GetProperty("name").GetString()?.Length > 0)
        );
        Assert.Contains(purchasingProposals, proposal => proposal.GetProperty("lines").GetArrayLength() == 1);
    }

    [Fact]
    public async Task RealRevisionReleaseDeliveryReceiptInvoiceAndWarehouseReturn()
    {
        using var f = new AuthenticationFactory();
        var account = await f.CreateUserAsync("Supplier");
        var receiver = await f.CreateUserAsync("WarehouseManager");
        var purchasingUser = await f.CreateUserAsync("PurchasingManager");
        var otherSupplier = await f.CreateUserAsync("Supplier");
        await using var db = new ApplicationDbContext(f.DatabaseOptions);
        var supplierIdentity = await db.Users.SingleAsync(user => user.Id == account.Id);
        supplierIdentity.Email = $"{account.UserName}@example.test";
        supplierIdentity.NormalizedEmail = supplierIdentity.Email.ToUpperInvariant();
        supplierIdentity.EmailConfirmed = true;
        var purchasingIdentity = await db.Users.SingleAsync(user => user.Id == purchasingUser.Id);
        purchasingIdentity.Email = $"{purchasingUser.UserName}@example.test";
        purchasingIdentity.NormalizedEmail = purchasingIdentity.Email.ToUpperInvariant();
        purchasingIdentity.EmailConfirmed = true;
        db.SupplierProfiles.Add(new SupplierProfile { UserId = account.Id, Notifications = true });
        db.PurchasingUserPreferences.Add(
            new PurchasingUserPreference
            {
                Id = Guid.NewGuid(),
                UserId = purchasingUser.Id,
                NotifyOnSupplierResponses = true,
                NotifyOnDeliveryUpdates = true,
                NotifyOnInvoiceUpdates = true,
                Revision = 1,
            }
        );
        var site = new Location
        {
            Id = Guid.NewGuid(),
            Name = "Central",
            Code = "WH-101",
            Type = "Warehouse",
            Status = "Active",
        };
        var category = new Category { Id = Guid.NewGuid(), Name = "Food" };
        var unit = new Unit { Id = Guid.NewGuid(), Name = "Pack" };
        var product = new Product
        {
            Id = Guid.NewGuid(),
            Name = "Milk",
            CategoryId = category.Id,
            Category = category,
            BaseUnitId = unit.Id,
            BaseUnit = unit,
        };
        var sku = new ProductSku
        {
            Id = Guid.NewGuid(),
            ProductId = product.Id,
            Sku = "MILK",
            NormalizedSku = "MILK",
        };
        db.AddRange(
            site,
            product,
            sku,
            new UserLocationAssignment
            {
                UserId = receiver.Id,
                LocationId = site.Id,
                AssignedAtUtc = DateTimeOffset.UtcNow,
            }
        );
        await db.SaveChangesAsync();
        using var buyer = await Login(f, purchasingUser);
        using var seller = await Login(f, account);
        using var other = await Login(f, otherSupplier);
        using var warehouse = await Login(f, receiver);
        using var choices = await JsonDocument.ParseAsync(
            await buyer.GetStreamAsync("/api/purchasing/purchase-orders/references")
        );
        var warehouseId = choices
            .RootElement.GetProperty("warehouses")
            .EnumerateArray()
            .Single(choice => choice.GetProperty("name").GetString() == site.Name)
            .GetProperty("id")
            .GetString()!;
        var productId = choices
            .RootElement.GetProperty("products")
            .EnumerateArray()
            .Single(choice => choice.GetProperty("code").GetString() == sku.Sku)
            .GetProperty("id")
            .GetString()!;
        var draft = await buyer.PostAsJsonAsync(
            "/api/purchasing/purchase-orders/drafts",
            new
            {
                supplierId = account.Id,
                warehouseId,
                notes = "private buyer note",
                lines = new[] { new { productId, quantity = 3 } },
            }
        );
        Assert.True(draft.IsSuccessStatusCode, await draft.Content.ReadAsStringAsync());
        var po = (await draft.Content.ReadFromJsonAsync<PurchaseOrderResponse>())!;
        Assert.Single((await Read(buyer, Inbox)).GetProperty("drafts").EnumerateArray());
        Assert.Empty((await Read(seller)).GetProperty("orders").EnumerateArray());
        var release = $"{Inbox}/orders/{po.Id}/release";
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (await buyer.PostAsJsonAsync(release, new ReleaseInput(po.Revision, [-1m]))).StatusCode
        );
        var releaseResponse = await buyer.PostAsJsonAsync(release, new ReleaseInput(po.Revision, [12.50m]));
        Assert.True(releaseResponse.IsSuccessStatusCode, await releaseResponse.Content.ReadAsStringAsync());
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (await buyer.PostAsJsonAsync(release, new ReleaseInput(po.Revision, [12.50m]))).StatusCode
        );
        await AssertOutboxAsync(f, 1, PurchasingEmailEventType.PurchaseOrderIssued);
        Assert.Equal(
            HttpStatusCode.Conflict,
            (
                await buyer.PutAsJsonAsync(
                    $"/api/purchasing/purchase-orders/drafts/{po.Id}?revision={po.Revision}",
                    new
                    {
                        supplierId = account.Id,
                        warehouseId,
                        lines = new[] { new { productId, quantity = 5 } },
                    }
                )
            ).StatusCode
        );
        Assert.DoesNotContain("private buyer note", await seller.GetStringAsync(Workspace));
        Assert.Empty((await Read(other)).GetProperty("orders").EnumerateArray());
        var path = $"{Supplier}/orders/{po.Id}/";
        var accept = new DecisionInput(1, "Accepted", "");
        Assert.Equal(HttpStatusCode.NotFound, (await other.PostAsJsonAsync(path + "response", accept)).StatusCode);
        Assert.Equal(
            HttpStatusCode.Conflict,
            (
                await seller.PostAsJsonAsync(path + "delivery-note", new DeliveryNoteInput(1, [new("MILK", 1)]))
            ).StatusCode
        );
        (await seller.PostAsJsonAsync(path + "response", accept)).EnsureSuccessStatusCode();
        await AssertOutboxAsync(f, 2, PurchasingEmailEventType.SupplierResponseUpdated);
        var invalidDeliveryNote = new DeliveryNoteInput(2, [new("MILK", 4)]);
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (await seller.PostAsJsonAsync(path + "delivery-note", invalidDeliveryNote)).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.NotFound,
            (await other.PostAsJsonAsync(path + "delivery-note", new DeliveryNoteInput(2, [new("MILK", 2)]))).StatusCode
        );
        var deliveryNoteResponse = await seller.PostAsJsonAsync(
            path + "delivery-note",
            new DeliveryNoteInput(2, [new("MILK", 2)])
        );
        Assert.True(deliveryNoteResponse.IsSuccessStatusCode, await deliveryNoteResponse.Content.ReadAsStringAsync());
        var deliveryNote = (await deliveryNoteResponse.Content.ReadFromJsonAsync<DeliveryNoteView>())!;
        Assert.StartsWith("DN-", deliveryNote.Reference);
        Assert.Equal(po.Reference, deliveryNote.PurchaseOrderReference);
        Assert.Equal(account.UserName, deliveryNote.Supplier);
        Assert.Equal(site.Name, deliveryNote.Warehouse);
        Assert.Equal("MILK", Assert.Single(deliveryNote.Lines).Sku);
        Assert.Equal(2, deliveryNote.Lines[0].Quantity);
        Assert.Equal(
            HttpStatusCode.Conflict,
            (
                await seller.PostAsJsonAsync(path + "delivery-note", new DeliveryNoteInput(2, [new("MILK", 2)]))
            ).StatusCode
        );
        var followUpNote = await seller.PostAsJsonAsync(
            path + "delivery-note",
            new DeliveryNoteInput(3, [new("MILK", 1)])
        );
        Assert.True(followUpNote.IsSuccessStatusCode, await followUpNote.Content.ReadAsStringAsync());
        var sellerNotes = (await Read(seller))
            .GetProperty("orders")[0]
            .GetProperty("deliveryNotes")
            .EnumerateArray()
            .ToArray();
        Assert.Equal(2, sellerNotes.Length);
        Assert.Equal(3, sellerNotes.Sum(item => item.GetProperty("lines")[0].GetProperty("quantity").GetInt32()));
        Assert.Equal(
            2,
            (await Read(buyer, Inbox)).GetProperty("orders")[0].GetProperty("deliveryNotes").GetArrayLength()
        );
        await f.MutateAsync(async (database, _) => Assert.Equal(0, await database.WarehouseGoodsReceipts.CountAsync()));
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (await seller.PostAsJsonAsync(path + "shipment", new DecisionInput(4, "Received", ""))).StatusCode
        );
        (
            await seller.PostAsJsonAsync(path + "shipment", new DecisionInput(4, "Dispatched", "Dispatch confirmed"))
        ).EnsureSuccessStatusCode();
        await AssertOutboxAsync(f, 3, PurchasingEmailEventType.SupplierShipmentUpdated);
        Assert.Equal(
            HttpStatusCode.Conflict,
            (await seller.PostAsJsonAsync(path + "invoice", new InvoiceInput(5))).StatusCode
        );
        const string inbound = "/api/warehouse/inbound-orders/receive";
        var receipt = new
        {
            linkedReference = po.Reference,
            supplierName = account.UserName,
            lines = new[]
            {
                new
                {
                    sku = sku.Sku,
                    productName = product.Name,
                    orderedQty = 3,
                    receivedQty = 3,
                },
            },
        };
        using var wrongSite = await Login(f, await f.CreateUserAsync("WarehouseStaff"));
        Assert.Equal(HttpStatusCode.Forbidden, (await wrongSite.PostAsJsonAsync(inbound, receipt)).StatusCode);
        (await warehouse.PostAsJsonAsync(inbound, receipt)).EnsureSuccessStatusCode();
        await AssertOutboxAsync(f, 4, PurchasingEmailEventType.GoodsReceiptRecorded);
        Assert.Equal(HttpStatusCode.BadRequest, (await warehouse.PostAsJsonAsync(inbound, receipt)).StatusCode);
        var received = (await Read(warehouse, "/api/warehouse/supplier-returns/receipts"))[0];
        Assert.Equal(3, received.GetProperty("remaining").GetInt32());
        var receiptLineId = received.GetProperty("receiptLineId").GetGuid();
        (await seller.PostAsJsonAsync(path + "invoice", new InvoiceInput(6))).EnsureSuccessStatusCode();
        Assert.Equal(
            HttpStatusCode.Conflict,
            (await seller.PostAsJsonAsync(path + "invoice", new InvoiceInput(6))).StatusCode
        );
        await AssertOutboxAsync(f, 5, PurchasingEmailEventType.SupplierInvoiceIssued);
        Assert.Equal(37.5m, (await Read(buyer, Inbox)).GetProperty("orders")[0].GetProperty("total").GetDecimal());
        const string returns = "/api/warehouse/supplier-returns";
        var report = new ReturnInput(receiptLineId, 2, "Damaged", "Damaged packaging");
        Assert.Equal(HttpStatusCode.Forbidden, (await seller.PostAsJsonAsync(returns, report)).StatusCode);
        (await warehouse.PostAsJsonAsync(returns, report)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.BadRequest, (await warehouse.PostAsJsonAsync(returns, report)).StatusCode);
        Assert.Single((await Read(seller)).GetProperty("orders")[0].GetProperty("returns").EnumerateArray());
        Assert.Equal(1, (await Read(warehouse, returns + "/receipts"))[0].GetProperty("remaining").GetInt32());
        Assert.Equal(HttpStatusCode.Forbidden, (await seller.GetAsync(returns + "/receipts")).StatusCode);
    }

    private static async Task AssertOutboxAsync(
        AuthenticationFactory factory,
        int expectedCount,
        PurchasingEmailEventType expectedLatestEvent
    )
    {
        await using var database = new ApplicationDbContext(factory.DatabaseOptions);
        var messages = await database.EmailOutboxMessages.AsNoTracking().ToListAsync();
        Assert.Equal(expectedCount, messages.Count);
        Assert.Contains(messages, message => message.EventType == expectedLatestEvent);
    }
}
