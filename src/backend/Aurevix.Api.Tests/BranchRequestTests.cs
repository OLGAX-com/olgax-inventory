using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Admin.MasterData;
using Aurevix.Api.Modules.Branch;
using Aurevix.Api.Modules.Warehouse.Contracts;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class BranchRequestTests
{
    private const string Workspace = "/api/branch/workspace";
    private const string Entries = "/api/branch/entries";
    private const string Orders = "/api/branch/warehouse-requests";
    private const string Demand = "/api/purchasing/purchase-orders/branch-requests";

    private sealed record Accounts(ApplicationUser Manager, ApplicationUser Staff, ApplicationUser Other,
        ApplicationUser Warehouse, ApplicationUser Buyer, Guid Destination, Guid Product);

    private static async Task<Accounts> Seed(AuthenticationFactory factory)
    {
        var manager = await factory.CreateUserAsync("BranchManager");
        var staff = await factory.CreateUserAsync("BranchStaff");
        var other = await factory.CreateUserAsync("BranchManager");
        var warehouse = await factory.CreateUserAsync("WarehouseManager");
        var buyer = await factory.CreateUserAsync("PurchasingManager");
        static Location Site(string code, string type = "Branch") => new()
        {
            Id = Guid.NewGuid(), Code = code, NormalizedCode = code,
            Name = code, NormalizedName = code, Type = type, Status = "Active",
        };
        var branch = Site("BR-A");
        var central = Site("WH_001", "Warehouse");
        var sku = Guid.NewGuid();
        await factory.MutateAsync(async (db, _) =>
        {
            db.Locations.Add(central);
            db.BranchMembers.AddRange(
                new BranchMember { UserId = manager.Id, Location = branch },
                new BranchMember { UserId = staff.Id, Location = branch },
                new BranchMember { UserId = other.Id, Location = Site("BR-B") });
            db.ProductSkus.Add(new ProductSku
            {
                Id = sku, Sku = "TEA", NormalizedSku = "TEA",
                Product = new Product
                {
                    Name = "Tea", Category = new Category { Name = "Tea", NormalizedName = "TEA" },
                    BaseUnit = new Unit { Name = "Pack", NormalizedName = "PACK" },
                },
            });
            var zone = new WarehouseZone { Code = "FOOD", NormalizedCode = "FOOD", Name = "Food" };
            foreach (var code in new[] { "TEA", "COFFEE", "RICE", "BLOCKED" })
                db.WarehouseStockItems.Add(new WarehouseStockItem
                {
                    Zone = zone, Sku = code, NormalizedSku = code, Barcode = "bar-" + code,
                    Name = "Product " + code, StockQty = 100, Category = "Food",
                    IsQuarantined = code == "BLOCKED", MasterProductSkuId = code == "TEA" ? sku : null,
                });
            await db.SaveChangesAsync();
        });
        return new(manager, staff, other, warehouse, buyer, central.Id, sku);
    }

    private static async Task<HttpClient> Client(AuthenticationFactory factory, ApplicationUser user)
    {
        var client = factory.NewClient();
        var session = await factory.LoginAsync(client, user);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", session.AccessToken);
        return client;
    }

    [Theory]
    [InlineData("Approved")]
    [InlineData("Rejected")]
    public async Task DecisionsAreScopedAndPreserveTheRequestAndReview(string status)
    {
        using var factory = new AuthenticationFactory();
        var a = await Seed(factory);
        using var manager = await Client(factory, a.Manager);
        using var staff = await Client(factory, a.Staff);
        using var other = await Client(factory, a.Other);
        using var anonymous = factory.NewClient();
        var draft = new EntryInput("Request", a.Product, 8, "Shelf empty", null, "High");
        Assert.Equal(HttpStatusCode.BadRequest, (await staff.PostAsJsonAsync(Entries, draft with { Quantity = 0 })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await manager.PostAsJsonAsync(Entries, draft)).StatusCode);
        (await staff.PostAsJsonAsync(Entries, draft)).EnsureSuccessStatusCode();
        var data = await manager.GetFromJsonAsync<JsonElement>(Workspace);
        var request = data.GetProperty("entries")[0];
        var url = Entries + "/" + request.GetProperty("id").GetString();
        var decision = new ReviewInput(status, Comment: "Manager feedback");
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.PatchAsJsonAsync(url, decision)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await staff.PatchAsJsonAsync(url, decision)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await other.PatchAsJsonAsync(url, decision)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await manager.PatchAsJsonAsync(url, new ReviewInput("Rejected", Comment: " "))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await manager.PatchAsJsonAsync(url, new ReviewInput("Dispatched"))).StatusCode);
        (await manager.PatchAsJsonAsync(url, decision)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Conflict, (await manager.PatchAsJsonAsync(url, decision)).StatusCode);
        var mine = await staff.GetFromJsonAsync<JsonElement>(Workspace);
        Assert.Equal("Shelf empty", mine.GetProperty("entries")[0].GetProperty("note").GetString());
        var events = mine.GetProperty("requestEvents");
        Assert.Equal(2, events.GetArrayLength());
        Assert.Equal("Pending", events[0].GetProperty("stage").GetString());
        Assert.Equal(status, events[1].GetProperty("stage").GetString());
        Assert.Equal("Manager feedback", events[1].GetProperty("comment").GetString());
        Assert.Equal(a.Manager.UserName, events[1].GetProperty("actor").GetString());
        var foreign = await other.GetFromJsonAsync<JsonElement>(Workspace + "?locationId=" + request.GetProperty("locationId"));
        Assert.Empty(foreign.GetProperty("requestEvents").EnumerateArray());
        Assert.Empty(foreign.GetProperty("entries").EnumerateArray());
    }

    [Fact]
    public async Task InvalidOrdersAreRejectedWithoutPartialWrites()
    {
        using var factory = new AuthenticationFactory();
        var a = await Seed(factory);
        using var manager = await Client(factory, a.Manager);
        using var staff = await Client(factory, a.Staff);
        var draft = Order(a);
        Assert.Equal(HttpStatusCode.Forbidden, (await staff.PostAsJsonAsync(Orders, draft)).StatusCode);
        foreach (var bad in new[]
        {
            draft with { Title = " " }, draft with { RequiredOn = DateOnly.MinValue },
            draft with { Priority = "Invalid" }, draft with { DestinationId = Guid.NewGuid() },
            draft with { Reason = "" }, draft with { Lines = [] },
            draft with { Lines = [new(null, 1, "COFFEE"), new(null, 2, "BLOCKED")] },
            draft with { Lines = [new(a.Product, 0)] },
            draft with { Lines = [new(a.Product, 5, "RICE")] },
            draft with { Lines = [new(a.Product, 1), new(null, 2, "TEA")] },
            draft with { Lines = [new(null, int.MaxValue, "COFFEE"), new(a.Product, 2)] },
        })
            Assert.Equal(HttpStatusCode.BadRequest, (await manager.PostAsJsonAsync(Orders, bad)).StatusCode);
        using var db = new ApplicationDbContext(factory.DatabaseOptions);
        Assert.Empty(db.BranchEntries);
        Assert.Empty(db.BranchRequestEvents);
        Assert.Single(db.ProductSkus);
    }

    private static WarehouseRequest Order(Accounts a) => new(a.Destination,
        [new(a.Product, 8, "TEA"), new(null, 3, "COFFEE"), new(null, 4, "RICE")],
        "Restock shelves", "High", DateOnly.FromDateTime(DateTime.UtcNow.AddDays(2)),
        "Weekend demand", "Use receiving desk");

    [Fact]
    public async Task WarehouseRejectionReachesAllLinesWithoutChangingStock()
    {
        using var factory = new AuthenticationFactory();
        var a = await Seed(factory);
        using var manager = await Client(factory, a.Manager);
        using var warehouse = await Client(factory, a.Warehouse);
        (await manager.PostAsJsonAsync(Orders, Order(a))).EnsureSuccessStatusCode();
        var snapshot = await warehouse.GetFromJsonAsync<WarehouseFullWorkspaceDto>("/api/warehouse/workspace");
        var order = Assert.Single(snapshot!.Requests, r => r.BranchCode == "BR-A");
        var path = "/api/warehouse/requests/" + order.Id;
        (await warehouse.PostAsJsonAsync(path + "/reject", new { reason = "Unavailable" })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.BadRequest, (await warehouse.PostAsync(path + "/approve", null)).StatusCode);
        var branch = await manager.GetFromJsonAsync<JsonElement>(Workspace);
        var rejections = branch.GetProperty("requestEvents").EnumerateArray()
            .Where(e => e.GetProperty("stage").GetString() == "Rejected").ToList();
        Assert.Equal(3, rejections.Count);
        Assert.All(rejections, e => Assert.Equal("Unavailable", e.GetProperty("comment").GetString()));
        using var db = new ApplicationDbContext(factory.DatabaseOptions);
        Assert.Empty(db.BranchStocks);
        Assert.All(db.WarehouseStockItems, item => Assert.Equal(100, item.StockQty));
    }

    [Fact]
    public async Task ClosingAnOrderInProgressAtUpgradeAccountsForEarlierUncreditedDispatch()
    {
        using var factory = new AuthenticationFactory();
        var a = await Seed(factory);
        using var manager = await Client(factory, a.Manager);
        using var warehouse = await Client(factory, a.Warehouse);
        var order = Order(a);
        (await manager.PostAsJsonAsync(Orders, order with { Lines = order.Lines[..2] })).EnsureSuccessStatusCode();
        var snapshot = await warehouse.GetFromJsonAsync<WarehouseFullWorkspaceDto>("/api/warehouse/workspace");
        var request = Assert.Single(snapshot!.Requests, r => r.BranchCode == "BR-A");
        (await warehouse.PostAsync("/api/warehouse/requests/" + request.Id + "/approve", null)).EnsureSuccessStatusCode();
        // The previous release held back all credits until the entire group was dispatched.
        string taskCode;
        using (var db = new ApplicationDbContext(factory.DatabaseOptions))
        {
            var tasks = await db.WarehousePickingTasks.Where(t => t.RequestCode == request.Id).ToListAsync();
            db.BranchRequestEvents.RemoveRange(db.BranchRequestEvents);
            foreach (var task in tasks)
            {
                task.Status = task.Sku == "TEA" ? "Completed" : "Ready for Dispatch";
                task.PickedQty = task.ApprovedQty;
                task.RemainingQty = 0;
                task.Progress = 100;
            }
            taskCode = tasks.Single(t => t.Sku == "COFFEE").TaskCode;
            await db.SaveChangesAsync();
        }
        var path = "/api/warehouse/picking-tasks/" + taskCode + "/complete";
        (await warehouse.PostAsync(path, null)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.BadRequest, (await warehouse.PostAsync(path, null)).StatusCode);
        using var check = new ApplicationDbContext(factory.DatabaseOptions);
        Assert.Equal(11, await check.BranchStocks.SumAsync(s => s.Quantity));
        Assert.Equal(2, await check.BranchRequestEvents.CountAsync(e => e.Stage == "Dispatched"));
    }

    [Fact]
    public Task MultiLineRequestThroughPurchasingAndWarehouse() => Fulfillment(false);

    [PostgresFact]
    public Task PostgresRequestHistoryAndDispatch() => Fulfillment(true);

    private static async Task Fulfillment(bool postgres)
    {
        using var factory = new AuthenticationFactory(postgres: postgres);
        var a = await Seed(factory);
        using var manager = await Client(factory, a.Manager);
        using var warehouse = await Client(factory, a.Warehouse);
        using var buyer = await Client(factory, a.Buyer);
        using var staff = await Client(factory, a.Staff);
        using var other = await Client(factory, a.Other);
        var reply = await manager.PostAsJsonAsync(Orders, Order(a));
        reply.EnsureSuccessStatusCode();
        var groupId = Guid.Parse(reply.Headers.GetValues("X-Request-Id").Single());
        var demand = await buyer.GetFromJsonAsync<JsonElement>(Demand);
        Assert.Equal(groupId, demand[0].GetProperty("id").GetGuid());
        Assert.Equal(3, demand[0].GetProperty("lines").GetArrayLength());
        Assert.Equal(HttpStatusCode.Forbidden, (await manager.GetAsync(Demand)).StatusCode);
        var snapshot = await warehouse.GetFromJsonAsync<WarehouseFullWorkspaceDto>("/api/warehouse/workspace");
        var order = Assert.Single(snapshot!.Requests, r => r.BranchCode == "BR-A");
        var endpoint = "/api/warehouse/requests/" + order.Id;
        var branch = await manager.GetFromJsonAsync<JsonElement>(Workspace);
        Assert.Equal(order.Id, branch.GetProperty("warehouseLinks")[0].GetProperty("requestCode").GetString());
        Assert.Empty((await other.GetFromJsonAsync<JsonElement>(Workspace)).GetProperty("warehouseLinks").EnumerateArray());
        Assert.Empty((await staff.GetFromJsonAsync<JsonElement>(Workspace)).GetProperty("requestEvents").EnumerateArray());
        var line = branch.GetProperty("entries")[0];
        Assert.Equal(HttpStatusCode.BadRequest, (await manager.PatchAsJsonAsync(Entries + "/" + line.GetProperty("id"),
            new ReviewInput("Approved"))).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await manager.PostAsync(endpoint + "/approve", null)).StatusCode);
        (await warehouse.PostAsJsonAsync(endpoint + "/adjust-quantity",
            new { items = new[] { new { sku = "TEA", quantity = 6 } }, reason = "Limited supply" })).EnsureSuccessStatusCode();
        (await warehouse.PostAsync(endpoint + "/approve", null)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.BadRequest, (await warehouse.PostAsync(endpoint + "/approve", null)).StatusCode);
        var after = await warehouse.GetFromJsonAsync<WarehouseFullWorkspaceDto>("/api/warehouse/workspace");
        var tasks = after!.PickingTasks.Where(t => t.RequestId == order.Id).OrderByDescending(t => t.ApprovedQty).ToArray();
        Assert.Equal(3, tasks.Length);
        for (var i = 0; i < tasks.Length; i++)
        {
            var path = "/api/warehouse/picking-tasks/" + tasks[i].Id;
            (await warehouse.PostAsync(path + "/start", null)).EnsureSuccessStatusCode();
            (await warehouse.PostAsJsonAsync(path + "/confirm-qty", new { pickedQty = tasks[i].ApprovedQty })).EnsureSuccessStatusCode();
            foreach (var action in new[] { "verify", "start-packing", "complete-packing", "ready-dispatch" })
                (await warehouse.PostAsync(path + "/" + action, null)).EnsureSuccessStatusCode();
            if (i == 2)
                (await warehouse.PostAsJsonAsync(path + "/reject-dispatch", new { reason = "Damaged pack" })).EnsureSuccessStatusCode();
            else
            {
                (await warehouse.PostAsync(path + "/complete", null)).EnsureSuccessStatusCode();
                Assert.Equal(HttpStatusCode.BadRequest, (await warehouse.PostAsync(path + "/complete", null)).StatusCode);
            }
            using var verify = new ApplicationDbContext(factory.DatabaseOptions);
            Assert.Equal(Math.Min(i + 1, 2), await verify.BranchStocks.CountAsync());
        }
        using var db = new ApplicationDbContext(factory.DatabaseOptions);
        Assert.Equal(10, await db.BranchStocks.SumAsync(s => s.Quantity));
        Assert.Equal(100, (await db.WarehouseStockItems.SingleAsync(s => s.Sku == "COFFEE")).StockQty);
        var tea = await db.BranchEntries.SingleAsync(e => e.ProductSkuId == a.Product);
        Assert.Equal("Weekend demand", tea.Note);
        var events = await db.BranchRequestEvents.Where(e => e.EntryId == tea.Id).OrderBy(e => e.Id).ToListAsync();
        Assert.Equal(8, events.First().Quantity);
        Assert.Equal("Restock shelves", events.First().Title);
        Assert.Equal(6, events.Last().Quantity);
        Assert.Equal("Dispatched", events.Last().Stage);
        Assert.Contains(events, e => e.Stage == "Quantity adjusted");
        Assert.Contains(events, e => e.Stage == "Approved" && e.Actor == a.Warehouse.UserName);
        Assert.Equal(1, await db.BranchEntries.CountAsync(e => e.Status == "Rejected"));
        Assert.Equal(2, await db.BranchEntries.CountAsync(e => e.Status == "Dispatched"));
    }
}
