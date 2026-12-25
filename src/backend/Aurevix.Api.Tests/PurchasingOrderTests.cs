using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Aurevix.Api.Modules.Purchasing.Orders.Contracts;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class PurchasingOrderTests
{
    // Relative to today, so the tests stay valid when a fixed date would have passed.
    private static readonly DateOnly FutureDeliveryDate = DateOnly.FromDateTime(DateTime.UtcNow).AddDays(30);

    [Fact]
    public async Task PurchasingManagerCanCreateListAndUpdateOwnedDraft()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var user = await factory.CreateUserAsync("PurchasingManager");
        await AuthenticateAsync(factory, client, user);

        var createdResponse = await client.PostAsJsonAsync("/api/purchasing/purchase-orders/drafts", Request());
        Assert.Equal(HttpStatusCode.Created, createdResponse.StatusCode);
        var created = await createdResponse.Content.ReadFromJsonAsync<PurchaseOrderResponse>();
        Assert.NotNull(created);
        Assert.NotEqual(Guid.Empty, created.Id);
        Assert.StartsWith("POD-", created.Reference);
        Assert.Equal("Draft", created.Status);
        Assert.Equal("sup-01", created.Supplier.Id);
        Assert.Equal("wh-kelaniya", created.Warehouse.Id);
        Assert.Single(created.Lines);
        Assert.Equal("SKU-C01", created.Lines[0].ProductCode);
        Assert.Equal(12, created.Lines[0].Quantity);
        Assert.Equal(1, created.Revision);

        var initialHistory = await client.GetFromJsonAsync<PurchaseOrderRevisionResponse[]>(
            $"/api/purchasing/purchase-orders/drafts/{created.Id}/revisions"
        );
        Assert.NotNull(initialHistory);
        var initialRevision = Assert.Single(initialHistory);
        Assert.Equal(1, initialRevision.Revision);
        Assert.Equal(created.Reference, initialRevision.Reference);
        Assert.Equal(user.UserName, initialRevision.ChangedByUsername);
        Assert.Equal(created.Supplier.Id, initialRevision.SupplierId);
        Assert.Equal(created.Supplier.Name, initialRevision.SupplierName);
        Assert.Equal(created.Warehouse.Id, initialRevision.WarehouseId);
        Assert.Equal(created.Warehouse.Name, initialRevision.WarehouseName);
        Assert.Equal(created.CreatedAtUtc, initialRevision.OrderCreatedAtUtc);
        Assert.Equal(FutureDeliveryDate, initialRevision.ExpectedDeliveryDate);
        Assert.Equal("Pilot draft", initialRevision.Notes);
        Assert.Equal("Draft created", Assert.Single(initialRevision.Changes));
        var initialLine = Assert.Single(initialRevision.Lines);
        Assert.Equal("prd-coffee", initialLine.ProductId);
        Assert.Equal("SKU-C01", initialLine.ProductCode);
        Assert.Equal("Coffee Beans 1kg", initialLine.ProductName);
        Assert.Equal("bag", initialLine.Unit);
        Assert.Equal(12, initialLine.Quantity);
        Assert.Equal(DateTimeKind.Utc, initialRevision.ChangedAtUtc.UtcDateTime.Kind);

        var list = await client.GetFromJsonAsync<PurchaseOrderResponse[]>("/api/purchasing/purchase-orders/drafts");
        Assert.NotNull(list);
        Assert.Single(list);
        Assert.Equal(created.Id, list[0].Id);

        var fetched = await client.GetFromJsonAsync<PurchaseOrderResponse>(
            $"/api/purchasing/purchase-orders/drafts/{created.Id}"
        );
        Assert.NotNull(fetched);
        Assert.Equal(created.Id, fetched.Id);

        var update = Request(quantity: 18, notes: "Updated draft note");
        var updateResponse = await client.PutAsJsonAsync(
            $"/api/purchasing/purchase-orders/drafts/{created.Id}?revision={created.Revision}",
            update
        );
        Assert.Equal(HttpStatusCode.OK, updateResponse.StatusCode);
        var updated = await updateResponse.Content.ReadFromJsonAsync<PurchaseOrderResponse>();
        Assert.NotNull(updated);
        Assert.Equal(2, updated.Revision);
        Assert.Equal(18, Assert.Single(updated.Lines).Quantity);
        Assert.Equal("Updated draft note", updated.Notes);

        var updatedHistory = await client.GetFromJsonAsync<PurchaseOrderRevisionResponse[]>(
            $"/api/purchasing/purchase-orders/drafts/{created.Id}/revisions"
        );
        Assert.NotNull(updatedHistory);
        Assert.Equal(2, updatedHistory.Length);
        Assert.Equal(12, Assert.Single(updatedHistory[0].Lines).Quantity);
        Assert.Contains("Notes changed", updatedHistory[1].Changes);
        Assert.Contains("Product lines or quantities changed", updatedHistory[1].Changes);
        Assert.Equal(user.UserName, updatedHistory[1].ChangedByUsername);
        Assert.Equal(DateTimeKind.Utc, updatedHistory[1].ChangedAtUtc.UtcDateTime.Kind);

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            factory.MutateAsync(
                async (database, _) =>
                {
                    var snapshot = await database.PurchaseOrderRevisions.SingleAsync(item =>
                        item.PurchaseOrderId == created.Id && item.Revision == 1
                    );
                    snapshot.Notes = "attempted historical rewrite";
                    await database.SaveChangesAsync();
                }
            )
        );

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            factory.MutateAsync(
                async (database, _) =>
                {
                    var snapshot = await database.PurchaseOrderRevisions.SingleAsync(item =>
                        item.PurchaseOrderId == created.Id && item.Revision == 1
                    );
                    database.PurchaseOrderRevisions.Remove(snapshot);
                    await database.SaveChangesAsync();
                }
            )
        );

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            factory.MutateAsync(
                async (database, _) =>
                {
                    var line = await database.PurchaseOrderRevisionLines.SingleAsync(item =>
                        item.RevisionSnapshot!.PurchaseOrderId == created.Id && item.LineNumber == 1
                    );
                    database.PurchaseOrderRevisionLines.Remove(line);
                    await database.SaveChangesAsync();
                }
            )
        );

        await factory.MutateAsync(
            async (database, _) =>
            {
                var stored = await database
                    .PurchaseOrders.Include(order => order.Lines)
                    .SingleOrDefaultAsync(order => order.Id == created.Id);
                Assert.NotNull(stored);
                Assert.Equal(user.Id, stored.CreatedByUserId);
                Assert.Equal("Draft", stored.Status);
                Assert.Equal(18, Assert.Single(stored.Lines).Quantity);
            }
        );
    }

    [Fact]
    public async Task DraftEndpointsRequirePurchasingManagerAndCreatorOwnership()
    {
        using var factory = new AuthenticationFactory();
        using var buyer = factory.NewClient();
        var purchasingUser = await factory.CreateUserAsync("PurchasingManager");
        await AuthenticateAsync(factory, buyer, purchasingUser);
        var createdResponse = await buyer.PostAsJsonAsync("/api/purchasing/purchase-orders/drafts", Request());
        Assert.Equal(HttpStatusCode.Created, createdResponse.StatusCode);
        var created = (await createdResponse.Content.ReadFromJsonAsync<PurchaseOrderResponse>())!;

        using var otherBuyer = factory.NewClient();
        var otherUser = await factory.CreateUserAsync("PurchasingManager");
        await AuthenticateAsync(factory, otherBuyer, otherUser);
        Assert.Equal(
            HttpStatusCode.NotFound,
            (await otherBuyer.GetAsync($"/api/purchasing/purchase-orders/drafts/{created.Id}")).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.NotFound,
            (
                await otherBuyer.PutAsJsonAsync(
                    $"/api/purchasing/purchase-orders/drafts/{created.Id}?revision=1",
                    Request()
                )
            ).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.NotFound,
            (await otherBuyer.GetAsync($"/api/purchasing/purchase-orders/drafts/{created.Id}/revisions")).StatusCode
        );

        using var warehouseClient = factory.NewClient();
        var warehouseUser = await factory.CreateUserAsync("WarehouseManager");
        await AuthenticateAsync(factory, warehouseClient, warehouseUser);
        Assert.Equal(
            HttpStatusCode.Forbidden,
            (await warehouseClient.PostAsJsonAsync("/api/purchasing/purchase-orders/drafts", Request())).StatusCode
        );
    }

    [Fact]
    public async Task UpdateRejectsMissingAndOutdatedRevisions()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var user = await factory.CreateUserAsync("PurchasingManager");
        await AuthenticateAsync(factory, client, user);

        var createResponse = await client.PostAsJsonAsync("/api/purchasing/purchase-orders/drafts", Request());
        var created = (await createResponse.Content.ReadFromJsonAsync<PurchaseOrderResponse>())!;
        var missingRevisionResponse = await client.PutAsJsonAsync(
            $"/api/purchasing/purchase-orders/drafts/{created.Id}?revision=0",
            Request()
        );
        Assert.Equal(HttpStatusCode.BadRequest, missingRevisionResponse.StatusCode);
        var outdatedResponse = await client.PutAsJsonAsync(
            $"/api/purchasing/purchase-orders/drafts/{created.Id}?revision=7",
            Request()
        );
        Assert.Equal(HttpStatusCode.Conflict, outdatedResponse.StatusCode);
        var history = await client.GetFromJsonAsync<PurchaseOrderRevisionResponse[]>(
            $"/api/purchasing/purchase-orders/drafts/{created.Id}/revisions"
        );
        Assert.NotNull(history);
        Assert.Single(history);
    }

    private static DraftPurchaseOrderRequest Request(int quantity = 12, string? notes = "Pilot draft") =>
        new()
        {
            SupplierId = "sup-01",
            WarehouseId = "wh-kelaniya",
            ExpectedDeliveryDate = FutureDeliveryDate,
            Notes = notes,
            Lines = [new DraftPurchaseOrderLineRequest { ProductId = "prd-coffee", Quantity = quantity }],
        };

    private static async Task AuthenticateAsync(
        AuthenticationFactory factory,
        HttpClient client,
        Aurevix.Api.Auth.ApplicationUser user
    )
    {
        var login = await factory.LoginAsync(client, user);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", login.AccessToken);
    }
}
