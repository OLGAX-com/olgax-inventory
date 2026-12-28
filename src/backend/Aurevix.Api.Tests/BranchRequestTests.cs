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
    private const string Products = "/api/branch/warehouse-products";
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
    public async Task CatalogUsesTheOperationalSiteAndChecksEligibilityOnEveryWrite()
    {
        using var factory = new AuthenticationFactory();
        var a = await Seed(factory);
        using var manager = await Client(factory, a.Manager);
        using var staff = await Client(factory, a.Staff);
        using var anonymous = factory.NewClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.GetAsync(Products)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await staff.GetAsync(Products)).StatusCode);
        await factory.MutateAsync(async (db, _) =>
        {
            var site = await db.Locations.SingleAsync(l => l.Id == a.Destination);
            site.Code = site.NormalizedCode = "WH-001";
            var items = await db.WarehouseStockItems.ToDictionaryAsync(s => s.Sku);
            items["COFFEE"].StockQty = 0;
            items["RICE"].ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(-1));
            db.WarehouseStockItems.Add(new WarehouseStockItem
            {
                ZoneId = items["RICE"].ZoneId, Sku = "OTHER", NormalizedSku = "OTHER",
                WarehouseCode = "WH_002", Name = "Other site", StockQty = 100,
            });
            await db.SaveChangesAsync();
        });
        var catalog = await manager.GetFromJsonAsync<JsonElement>(Products);
        Assert.Equal(a.Destination, catalog.GetProperty("warehouse").GetProperty("id").GetGuid());
        var items = catalog.GetProperty("products").EnumerateArray().ToDictionary(p => p.GetProperty("sku").GetString()!);
        Assert.Equal(4, items.Count);
        Assert.DoesNotContain("OTHER", items.Keys);
        Assert.Equal("Pack", items["TEA"].GetProperty("unit").GetString());
        Assert.Equal("Out of stock", items["COFFEE"].GetProperty("status").GetString());
        Assert.Equal("Unavailable", items["BLOCKED"].GetProperty("status").GetString());
        Assert.Equal("Expired", items["RICE"].GetProperty("status").GetString());
        foreach (var q in new[] { "product%20te", "TEA", "bar-tea" })
        {
            var result = await manager.GetFromJsonAsync<JsonElement>(Products + "?q=" + q);
            Assert.Equal("TEA", Assert.Single(result.GetProperty("products").EnumerateArray()).GetProperty("sku").GetString());
        }
        var tea = items["TEA"].GetProperty("stockItemId").GetGuid();
        foreach (var bad in new RequestLine[]
        {
            new(null, 1, "COFFEE"), new(null, 1, "RICE"), new(null, 1, "OTHER"),
            new(a.Product, 101, "TEA", tea), new(a.Product, 1, "TEA", Guid.NewGuid()),
            new(null, 1, "RICE", tea),
        })
            Assert.Equal(HttpStatusCode.BadRequest, (await manager.PostAsJsonAsync(Orders, Order(a) with { Lines = [bad] })).StatusCode);
        var draft = Order(a) with { Lines = [new(a.Product, 1, "TEA", tea)] };
        (await manager.PostAsJsonAsync(Orders, draft)).EnsureSuccessStatusCode();
        await factory.MutateAsync(async (db, _) =>
        {
            (await db.Products.SingleAsync()).Status = "Inactive";
            await db.SaveChangesAsync();
        });
        Assert.Equal(HttpStatusCode.BadRequest, (await manager.PostAsJsonAsync(Orders, draft)).StatusCode);
        using var check = new ApplicationDbContext(factory.DatabaseOptions);
        Assert.Single(check.WarehouseBranchRequests);
        Assert.Single(check.ProductSkus);
    }

    [Fact]
    public async Task AmbiguousOrUnassignedSitesFailClosed()
    {
        using var factory = new AuthenticationFactory();
        var a = await Seed(factory);
        using var manager = await Client(factory, a.Manager);
        var other = new Location { Id = Guid.NewGuid(), Code = "OTHER", NormalizedCode = "OTHER",
            Name = "Other", NormalizedName = "OTHER", Type = "Warehouse", Status = "Active" };
        await factory.MutateAsync(async (db, _) =>
        {
            db.Locations.Add(other);
            db.Set<BranchManagerEmployment>().Add(new() { UserId = a.Manager.Id, WarehouseId = other.Id });
            await db.SaveChangesAsync();
        });
        Assert.Equal(HttpStatusCode.Conflict, (await manager.GetAsync(Products)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await manager.PostAsJsonAsync(Orders, Order(a))).StatusCode);
        await factory.MutateAsync(async (db, _) =>
        {
            db.Set<BranchManagerEmployment>().RemoveRange(db.Set<BranchManagerEmployment>());
            var site = await db.Locations.SingleAsync(l => l.Id == a.Destination);
            site.Code = site.NormalizedCode = "UNKNOWN";
            await db.SaveChangesAsync();
        });
        Assert.Equal(HttpStatusCode.Conflict, (await manager.GetAsync(Products)).StatusCode);
    }

    [PostgresFact]
    public async Task ConcurrentSubmissionRetriesRouteOnceAndReservationsPreventOversupply()
    {
        using var factory = new AuthenticationFactory(postgres: true);
        var a = await Seed(factory);
        using var manager = await Client(factory, a.Manager);
        using var other = await Client(factory, a.Other);
        using var warehouse = await Client(factory, a.Warehouse);
        var catalog = await manager.GetFromJsonAsync<JsonElement>(Products);
        var tea = catalog.GetProperty("products").EnumerateArray().Single(p => p.GetProperty("sku").GetString() == "TEA");
        var draft = Order(a) with { SubmissionId = Guid.NewGuid(),
            Lines = [new(a.Product, 65, "TEA", tea.GetProperty("stockItemId").GetGuid())] };
        var responses = await Task.WhenAll(manager.PostAsJsonAsync(Orders, draft), manager.PostAsJsonAsync(Orders, draft));
        Assert.All(responses, r => r.EnsureSuccessStatusCode());
        var code = Assert.Single(responses.Select(r => r.Headers.GetValues("X-Warehouse-Request").Single()).Distinct());
        using (var check = new ApplicationDbContext(factory.DatabaseOptions))
        {
            Assert.Single(check.BranchEntries);
            Assert.Single(check.WarehouseBranchRequests);
            Assert.Single(check.WarehouseNotifications.Where(n => n.Title.Contains(code)));
            Assert.Equal(100, check.WarehouseStockItems.Single(s => s.Sku == "TEA").StockQty);
        }
        Assert.Equal(HttpStatusCode.Conflict, (await manager.PostAsJsonAsync(Orders, draft with { Title = "Changed" })).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await other.PostAsJsonAsync(Orders, draft)).StatusCode);
        var second = await manager.PostAsJsonAsync(Orders, draft with { SubmissionId = Guid.NewGuid() });
        var secondCode = second.Headers.GetValues("X-Warehouse-Request").Single();
        var approvals = await Task.WhenAll(new[] { code, secondCode }.Select(c =>
            warehouse.PostAsync("/api/warehouse/requests/" + c + "/approve", null)));
        Assert.Single(approvals, r => r.StatusCode == HttpStatusCode.NoContent);
        Assert.Single(approvals, r => r.StatusCode == HttpStatusCode.BadRequest);
        var remaining = await manager.GetFromJsonAsync<JsonElement>(Products + "?q=TEA");
        Assert.Equal(35, remaining.GetProperty("products")[0].GetProperty("stockQty").GetInt32());
        Assert.Equal(HttpStatusCode.BadRequest, (await manager.PostAsJsonAsync(Orders, draft with { SubmissionId = Guid.NewGuid() })).StatusCode);
        using var db = new ApplicationDbContext(factory.DatabaseOptions);
        Assert.Equal(100, db.WarehouseStockItems.Single(s => s.Sku == "TEA").StockQty);
        Assert.Single(db.WarehousePickingTasks);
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
            // Simulate an old approval that debited stock up front, before reservation events.
            db.WarehouseAuditLogs.RemoveRange(db.WarehouseAuditLogs.Where(e => e.Type == "Reservation"));
            foreach (var item in db.WarehouseStockItems)
                item.StockQty -= tasks.SingleOrDefault(t => t.Sku == item.Sku)?.ApprovedQty ?? 0;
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
        Assert.Equal(97, check.WarehouseStockItems.Single(i => i.Sku == "COFFEE").StockQty);
        Assert.Equal(2, await check.BranchRequestEvents.CountAsync(e => e.Stage == "Dispatched"));
    }

    [Fact]
    public async Task DispatchRevalidatesPhysicalStockAndRollsBackOnShortage()
    {
        using var factory = new AuthenticationFactory();
        var a = await Seed(factory);
        using var manager = await Client(factory, a.Manager);
        using var warehouse = await Client(factory, a.Warehouse);
        var sent = await manager.PostAsJsonAsync(Orders, Order(a) with { Lines = [new(a.Product, 8)] });
        var code = sent.Headers.GetValues("X-Warehouse-Request").Single();
        var url = "/api/warehouse/requests/" + code;
        Assert.Equal(HttpStatusCode.BadRequest, (await warehouse.PostAsJsonAsync(url + "/reject", new { reason = " " })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await warehouse.PostAsJsonAsync(url + "/adjust-quantity",
            new { items = new[] { new { sku = "TEA", quantity = 12 } }, reason = "Extra" })).StatusCode);
        (await warehouse.PostAsync(url + "/approve", null)).EnsureSuccessStatusCode();
        string task;
        using (var db = new ApplicationDbContext(factory.DatabaseOptions))
        {
            var pick = await db.WarehousePickingTasks.SingleAsync();
            task = "/api/warehouse/picking-tasks/" + pick.TaskCode;
            pick.Status = "Ready for Dispatch";
            pick.PickedQty = pick.ApprovedQty;
            pick.RemainingQty = 0;
            pick.Progress = 100;
            db.WarehouseStockItems.Single(s => s.Sku == "TEA").StockQty = 2;
            await db.SaveChangesAsync();
        }
        Assert.Equal(HttpStatusCode.BadRequest, (await warehouse.PostAsync(task + "/complete", null)).StatusCode);
        using var check = new ApplicationDbContext(factory.DatabaseOptions);
        Assert.Empty(check.BranchStocks);
        Assert.Equal("Approved", check.BranchEntries.Single().Status);
        Assert.Equal("Ready for Dispatch", check.WarehousePickingTasks.Single().Status);
        Assert.Equal(2, check.WarehouseStockItems.Single(s => s.Sku == "TEA").StockQty);
        Assert.False(check.BranchRequestEvents.Any(e => e.Stage == "Dispatched"));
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
        Assert.Equal(groupId, order.GroupId);
        Assert.Equal(Order(a).Title, order.Title);
        Assert.Equal(Order(a).RequiredOn, order.RequiredOn);
        Assert.Equal(a.Manager.UserName, order.RequestedBy);
        Assert.Equal("High", order.Priority);
        Assert.Equal("Weekend demand", order.Reason);
        Assert.Equal("Use receiving desk", order.AdditionalNotes);
        Assert.All(order.Items, item => Assert.Equal(100, item.AvailableQty));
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
        var adjusted = after.Requests.Single(r => r.Id == order.Id).Items.Single(i => i.Sku == "TEA");
        Assert.Equal(8, adjusted.RequestedQty);
        Assert.Equal(6, adjusted.Qty);
        Assert.Equal(94, adjusted.AvailableQty);
        using (var beforeDispatch = new ApplicationDbContext(factory.DatabaseOptions))
            Assert.All(beforeDispatch.WarehouseStockItems, item => Assert.Equal(100, item.StockQty));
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
        Assert.Equal(94, (await db.WarehouseStockItems.SingleAsync(s => s.Sku == "TEA")).StockQty);
        Assert.Equal(96, (await db.WarehouseStockItems.SingleAsync(s => s.Sku == "RICE")).StockQty);
        var final = await warehouse.GetFromJsonAsync<WarehouseFullWorkspaceDto>("/api/warehouse/workspace");
        Assert.Equal(10, final!.Requests.Single(r => r.Id == order.Id).Items.Sum(i => i.FulfilledQty));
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
