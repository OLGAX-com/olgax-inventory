using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Warehouse;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Aurevix.Api.Tests;

/// <summary>A shelf is "Available" only when every product on it is out of stock.</summary>
public sealed class WarehouseShelfTests : IAsyncLifetime
{
    private readonly AuthenticationFactory factory = new();
    private readonly Guid shelfId = Guid.NewGuid();
    private HttpClient client = null!;

    public async Task InitializeAsync()
    {
        client = factory.NewClient();
        var login = await factory.LoginAsync(client, await factory.CreateUserAsync("WarehouseManager"));
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", login.AccessToken);
    }

    public Task DisposeAsync()
    {
        client.Dispose();
        factory.Dispose();
        return Task.CompletedTask;
    }

    [Theory]
    [InlineData(4, "Occupied", "Occupied")]
    [InlineData(0, "Occupied", "Available")]
    [InlineData(0, "Unavailable / Maintenance", "Unavailable / Maintenance")]
    public async Task Approved_count_of_zero_checks_the_other_products_on_the_shelf(
        int otherStock,
        string shelfStatus,
        string expected
    )
    {
        await SaveAsync(Shelf(shelfStatus, ("SKU-1", 5), ("SKU-2", otherStock)));
        await SaveAsync(
            new WarehouseStockAdjustment
            {
                Id = Guid.NewGuid(),
                AdjustmentCode = "ADJ-1",
                Sku = "SKU-1",
                ProductName = "Tea",
                RecordedQty = 5,
                CountedQty = 0,
                Variance = -5,
                Status = "Pending Review",
            }
        );

        var reply = await client.PostAsync("/api/warehouse/adjustments/ADJ-1/approve", null);

        Assert.True(reply.IsSuccessStatusCode, await reply.Content.ReadAsStringAsync());
        Assert.Equal(expected, await ShelfStatusAsync());
    }

    [Theory]
    [InlineData(3, "Occupied")]
    [InlineData(5, "Available")]
    public async Task Dispatch_checks_every_product_on_the_shelf_after_approval_reserves_stock(int firstQuantity, string expected)
    {
        await SaveAsync(Shelf("Occupied", ("SKU-1", 5), ("SKU-2", 5)));
        await SaveAsync(
            new WarehouseBranchRequest
            {
                Id = Guid.NewGuid(),
                RequestCode = "BREQ-1",
                Status = "Pending",
                Items =
                [
                    new WarehouseBranchRequestItem
                    {
                        Id = Guid.NewGuid(),
                        Sku = "SKU-1",
                        ProductName = "Tea",
                        Quantity = firstQuantity,
                    },
                    new WarehouseBranchRequestItem
                    {
                        Id = Guid.NewGuid(),
                        Sku = "SKU-2",
                        ProductName = "Rice",
                        Quantity = 5,
                    },
                ],
            }
        );

        var reply = await client.PostAsync("/api/warehouse/requests/BREQ-1/approve", null);

        Assert.True(reply.IsSuccessStatusCode, await reply.Content.ReadAsStringAsync());
        Assert.Equal("Occupied", await ShelfStatusAsync());
        await using var db = new ApplicationDbContext(factory.DatabaseOptions);
        var tasks = await db.WarehousePickingTasks.Where(t => t.RequestCode == "BREQ-1").ToListAsync();
        Assert.Equal(2, tasks.Count);
        foreach (var task in tasks)
        {
            Assert.Equal("Occupied", await ShelfStatusAsync());
            var path = "/api/warehouse/picking-tasks/" + task.TaskCode;
            (await client.PostAsync(path + "/start", null)).EnsureSuccessStatusCode();
            (await client.PostAsJsonAsync(path + "/confirm-qty", new { pickedQty = task.ApprovedQty })).EnsureSuccessStatusCode();
            foreach (var action in new[] { "verify", "start-packing", "complete-packing", "ready-dispatch", "complete" })
                (await client.PostAsync(path + "/" + action, null)).EnsureSuccessStatusCode();
        }
        Assert.Equal(expected, await ShelfStatusAsync());
    }

    [Fact]
    public async Task New_shelf_without_a_bin_name_never_exceeds_the_bin_column()
    {
        await SaveAsync(Shelf("Available"));

        var reply = await client.PostAsJsonAsync(
            "/api/warehouse/locations",
            new
            {
                locationCode = "SHELF-2",
                zoneCode = "ZONE-A",
                rack = "Rack 1",
                shelf = new string('9', 32),
                assignedStaff = "Staff",
            }
        );

        Assert.Equal(HttpStatusCode.BadRequest, reply.StatusCode);
        Assert.Contains("bin name", await reply.Content.ReadAsStringAsync());
    }

    private object[] Shelf(string status, params (string Sku, int Quantity)[] products)
    {
        var zone = new WarehouseZone
        {
            Id = Guid.NewGuid(),
            Code = "ZONE-A",
            NormalizedCode = "ZONE-A",
            Name = "Zone A",
        };
        var shelf = new WarehouseShelfLocation
        {
            Id = shelfId,
            Zone = zone,
            LocationCode = "SHELF-1",
            NormalizedLocationCode = "SHELF-1",
            Status = status,
        };
        var stock = products.Select(product => new WarehouseStockItem
        {
            Id = Guid.NewGuid(),
            Zone = zone,
            ShelfLocation = shelf,
            Sku = product.Sku,
            NormalizedSku = product.Sku,
            Barcode = product.Sku,
            Name = product.Sku,
            StockQty = product.Quantity,
        });
        return [shelf, .. stock];
    }

    private Task SaveAsync(params object[] rows) =>
        factory.MutateAsync(
            async (db, _) =>
            {
                db.AddRange(rows);
                await db.SaveChangesAsync();
            }
        );

    private async Task<string> ShelfStatusAsync()
    {
        await using var db = new ApplicationDbContext(factory.DatabaseOptions);
        return (await db.WarehouseShelfLocations.SingleAsync(shelf => shelf.Id == shelfId)).Status;
    }
}
