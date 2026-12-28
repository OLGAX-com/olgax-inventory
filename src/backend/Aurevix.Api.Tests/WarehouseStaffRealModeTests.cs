using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Warehouse;
using Aurevix.Api.Modules.Warehouse.Contracts;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class WarehouseStaffRealModeTests
{
    private const string Root = "/api/warehouse/";

    private static async Task<HttpClient> Login(AuthenticationFactory factory, ApplicationUser user)
    {
        var client = factory.NewClient();
        var session = await factory.LoginAsync(client, user);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", session.AccessToken);
        return client;
    }

    private static async Task<WarehouseFullWorkspaceDto> Load(HttpClient client) =>
        (await client.GetFromJsonAsync<WarehouseFullWorkspaceDto>(Root + "workspace"))!;

    [Fact]
    public Task AssignmentAndFulfillmentUseTheSignedInStaffAccount() => CheckFulfillment(false);

    [PostgresFact]
    public Task PostgreSQLStaffAssignmentsPersistThroughManagerDispatch() => CheckFulfillment(true);

    private static async Task CheckFulfillment(bool postgres)
    {
        using var factory = new AuthenticationFactory(postgres: postgres);
        var owner = await factory.CreateUserAsync("WarehouseStaff");
        var peer = await factory.CreateUserAsync("WarehouseStaff");
        var supervisor = await factory.CreateUserAsync("WarehouseManager");
        using var manager = await Login(factory, supervisor);
        using var staff = await Login(factory, owner);
        using var other = await Login(factory, peer);
        var empty = await Load(staff);
        Assert.Equal("WarehouseStaff", empty.Profile.Role);
        Assert.Empty(empty.Overview.Inventory);
        Assert.Empty(empty.PickingTasks);
        Assert.Empty(empty.Profile.AssignedZones);
        Assert.Empty(empty.Notifications);
        Assert.Empty(empty.Staff);
        Assert.Empty(empty.StaffDutySchedules ?? []);
        Assert.Null(empty.StaffCounts);
        Assert.Empty(empty.AssignableStaff!);
        Assert.Equal(HttpStatusCode.Forbidden, (await staff.GetAsync(Root + "reports")).StatusCode);

        using (var scope = factory.Services.CreateScope())
        {
            await scope
                .ServiceProvider.GetRequiredService<WarehouseWorkspaceService>()
                .EnsureBaselineSeededAsync(default);
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            await WarehouseWorkflowTestData.EnsureSeededAsync(db, default);
            foreach (var item in db.WarehouseStockItems)
            {
                item.ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddMonths(1));
                if (item.Sku == "SKU-M01")
                    item.StockQty = 60;
            }
            db.WarehouseRelocationTasks.Single(r => r.TaskCode == "REL-201").AssignedStaff = "@" + owner.UserName;
            db.WarehouseSopFindings.Single(f => f.FindingCode == "SOP-F-02").AssignedStaff = "@" + owner.UserName;
            await db.SaveChangesAsync();
        }
        const string request = Root + "requests/BREQ-1048/";
        foreach (var action in new[] { "approve", "reject", "picking-list" })
            Assert.Equal(HttpStatusCode.Forbidden, (await staff.PostAsync(request + action, null)).StatusCode);
        var initial = await Load(manager);
        Assert.Contains(initial.AssignableStaff!, a => a.Username == owner.UserName);
        Assert.DoesNotContain(initial.AssignableStaff!, a => a.Username == supervisor.UserName);
        var balance = initial.Overview.Inventory.Single(i => i.Sku == "SKU-R25").StockQty;
        (await manager.PostAsync(request + "approve", null)).EnsureSuccessStatusCode();
        var tasks = (await Load(manager)).PickingTasks.Where(i => i.RequestId == "BREQ-1048").ToArray();
        Assert.Equal(3, tasks.Length);
        Assert.Empty((await Load(staff)).Requests);
        Assert.DoesNotContain((await Load(staff)).PickingTasks, x => x.RequestId == "BREQ-1048");

        foreach (var task in tasks)
        {
            var path = Root + $"picking-tasks/{task.Id}/";
            Assert.Equal(HttpStatusCode.NotFound, (await staff.PostAsync(path + "start", null)).StatusCode);
            Assert.Equal(
                HttpStatusCode.BadRequest,
                (
                    await manager.PostAsJsonAsync(path + "assign", new { staffName = "@" + supervisor.UserName })
                ).StatusCode
            );
            (
                await manager.PostAsJsonAsync(path + "assign", new { staffName = "@" + owner.UserName })
            ).EnsureSuccessStatusCode();
            Assert.Contains((await Load(staff)).PickingTasks, p => p.Id == task.Id && p.Status == "Pending");
            Assert.DoesNotContain((await Load(other)).PickingTasks, p => p.Id == task.Id);
            Assert.Equal(HttpStatusCode.NotFound, (await other.PostAsync(path + "start", null)).StatusCode);
            foreach (var action in new[] { "assign", "verify", "ready-dispatch", "complete" })
                Assert.Equal(HttpStatusCode.Forbidden, (await staff.PostAsync(path + action, null)).StatusCode);
            (await staff.PostAsync(path + "start", null)).EnsureSuccessStatusCode();
            Assert.Equal(HttpStatusCode.BadRequest, (await staff.PostAsync(path + "start-packing", null)).StatusCode);
            var confirm = path + "confirm-qty";
            foreach (
                var bad in new[]
                {
                    new { pickedQty = 1, barcode = "" },
                    new { pickedQty = 1, barcode = "wrong" },
                    new { pickedQty = task.ApprovedQty + 1, barcode = task.Barcode },
                }
            )
                Assert.Equal(HttpStatusCode.BadRequest, (await staff.PostAsJsonAsync(confirm, bad)).StatusCode);
            var partial = new { pickedQty = 1, task.Barcode };
            (await staff.PostAsJsonAsync(confirm, partial)).EnsureSuccessStatusCode();
            Assert.Equal(HttpStatusCode.BadRequest, (await staff.PostAsJsonAsync(confirm, partial)).StatusCode);
            (
                await staff.PostAsJsonAsync(path + "discrepancy", new { note = "Check batch label" })
            ).EnsureSuccessStatusCode();
            var problem = (await Load(manager)).PickingTasks.Single(p => p.Id == task.Id);
            Assert.Equal("Discrepancy", problem.Status);
            Assert.Equal(1, problem.PickedQty);
            Assert.Equal("Check batch label", problem.DiscrepancyNote);
            (await staff.PostAsync(path + "start", null)).EnsureSuccessStatusCode();
            (
                await staff.PostAsJsonAsync(confirm, new { pickedQty = task.ApprovedQty, task.Barcode })
            ).EnsureSuccessStatusCode();
            (await manager.PostAsync(path + "verify", null)).EnsureSuccessStatusCode();
            Assert.Equal(HttpStatusCode.NotFound, (await other.PostAsync(path + "start-packing", null)).StatusCode);
            (await staff.PostAsync(path + "start-packing", null)).EnsureSuccessStatusCode();
            (await staff.PostAsync(path + "complete-packing", null)).EnsureSuccessStatusCode();
            Assert.Contains((await Load(manager)).PickingTasks, p => p.Id == task.Id && p.Status == "Packed");
            (await manager.PostAsync(path + "ready-dispatch", null)).EnsureSuccessStatusCode();
            Assert.Contains((await Load(staff)).PickingTasks, p => p.Id == task.Id && p.Status == "Ready for Dispatch");
            (await manager.PostAsync(path + "complete", null)).EnsureSuccessStatusCode();
        }
        Assert.Equal("Dispatched", (await Load(manager)).Requests.Single(r => r.Id == "BREQ-1048").Status);
        using var again = await Login(factory, owner);
        var done = await Load(again);
        Assert.Equal(3, done.PickingTasks.Count(p => p.RequestId == "BREQ-1048" && p.Status == "Completed"));
        Assert.Equal(balance - 40, done.Overview.Inventory.Single(i => i.Sku == "SKU-R25").StockQty);
        Assert.All(done.Overview.RecentLogs, l => Assert.Equal(owner.UserName, l.Actor));

        var hidden = await Load(other);
        Assert.DoesNotContain(hidden.RelocationTasks, r => r.Id == "REL-201");
        Assert.DoesNotContain(hidden.SopFindings, f => f.Id == "SOP-F-02");
        Assert.DoesNotContain(hidden.StaffTasks, t => t.Reference is "SOP-F-02" or "REL-201");
        const string move = Root + "relocations/REL-201/confirm";
        const string ack = Root + "sop/findings/SOP-F-02/acknowledge";
        foreach (var action in new[] { move, ack, Root + "staff-tasks/TSK-102/toggle" })
            Assert.Equal(HttpStatusCode.NotFound, (await other.PostAsync(action, null)).StatusCode);
        foreach (var action in new[] { move, ack })
        {
            (await again.PostAsync(action, null)).EnsureSuccessStatusCode();
            Assert.Equal(HttpStatusCode.BadRequest, (await again.PostAsync(action, null)).StatusCode);
        }
        const string evidence = Root + "sop/findings/SOP-F-02/evidence";
        var note = new { evidenceNote = "Replaced and checked" };
        Assert.Equal(HttpStatusCode.NotFound, (await other.PostAsJsonAsync(evidence, note)).StatusCode);
        (await again.PostAsJsonAsync(evidence, note)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.BadRequest, (await again.PostAsJsonAsync(evidence, note)).StatusCode);
        Assert.Equal(
            HttpStatusCode.Forbidden,
            (await again.PostAsync(Root + "sop/findings/SOP-F-02/sign-off", null)).StatusCode
        );
    }

    [Fact]
    public async Task DisplayNamesCannotClaimRosterTasksAndIncompleteAccountsAreIneligible()
    {
        using var factory = new AuthenticationFactory();
        var owner = await factory.CreateUserAsync("WarehouseStaff");
        var peer = await factory.CreateUserAsync("WarehouseStaff");
        var inactive = await factory.CreateUserAsync("WarehouseStaff");
        var pending = await factory.CreateUserAsync("WarehouseStaff");
        using var manager = await Login(factory, await factory.CreateUserAsync("WarehouseManager"));
        using var staff = await Login(factory, owner);
        using var other = await Login(factory, peer);
        await factory.MutateAsync(
            async (db, _) =>
            {
                await WarehouseWorkflowTestData.EnsureSeededAsync(db, default);
                db.Users.Single(u => u.Id == inactive.Id).IsActive = false;
                db.Users.Single(u => u.Id == pending.Id).AccountSetup = AccountSetupState.PasswordRequired;
                db.WarehouseStaffMembers.Single(m => m.EmployeeCode == "EMP-WH-011").Username = owner.UserName!;
                await db.SaveChangesAsync();
            }
        );
        var team = (await Load(manager)).AssignableStaff!;
        Assert.Contains(team, a => a.Username == owner.UserName);
        Assert.DoesNotContain(team, a => a.Username == inactive.UserName || a.Username == pending.UserName);
        var assigned = await Load(staff);
        Assert.Equal("EMP-WH-011", assigned.Profile.EmployeeId);
        var move = Assert.Single(assigned.RelocationTasks, r => r.Id == "REL-201");
        (
            await other.PutAsJsonAsync(Root + "profile", new { displayName = move.AssignedStaff })
        ).EnsureSuccessStatusCode();
        Assert.DoesNotContain((await Load(other)).RelocationTasks, r => r.Id == move.Id);
        Assert.Equal(
            HttpStatusCode.NotFound,
            (await other.PostAsync(Root + "relocations/REL-201/confirm", null)).StatusCode
        );
        await factory.MutateAsync(
            async (db, _) =>
            {
                db.WarehouseStaffMembers.Single(m => m.EmployeeCode == "EMP-WH-012").Name = move.AssignedStaff;
                await db.SaveChangesAsync();
            }
        );
        Assert.DoesNotContain((await Load(staff)).RelocationTasks, r => r.Id == move.Id);
    }

    [Fact]
    public async Task ProfileIdentityStockAndRequestsAreScopedAndSurviveLogin()
    {
        using var factory = new AuthenticationFactory();
        var owner = await factory.CreateUserAsync("WarehouseStaff");
        var peer = await factory.CreateUserAsync("WarehouseStaff");
        using var staff = await Login(factory, owner);
        using var other = await Login(factory, peer);
        using var manager = await Login(factory, await factory.CreateUserAsync("WarehouseManager"));
        using (var scope = factory.Services.CreateScope())
            await scope
                .ServiceProvider.GetRequiredService<WarehouseWorkspaceService>()
                .EnsureBaselineSeededAsync(default);

        var before = (await Load(other)).Profile;
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (
                await staff.PutAsJsonAsync(
                    Root + "profile",
                    new { displayName = "Test", email = "replace@example.test" }
                )
            ).StatusCode
        );
        (
            await staff.PutAsJsonAsync(
                Root + "profile",
                new
                {
                    username = peer.UserName,
                    displayName = "Warehouse Operator",
                    phone = "12345",
                    employeeId = "forged",
                    role = "WarehouseManager",
                    assignedZones = "forged",
                    shiftHours = "forged",
                }
            )
        ).EnsureSuccessStatusCode();
        (await staff.PutAsJsonAsync(Root + "preferences", new { themePreference = "dark" })).EnsureSuccessStatusCode();
        (
            await staff.PutAsJsonAsync(Root + "preferences", new { notificationsEnabled = false })
        ).EnsureSuccessStatusCode();
        using var again = await Login(factory, owner);
        var profile = (await Load(again)).Profile;
        Assert.Equal("Warehouse Operator", profile.DisplayName);
        Assert.Equal("WarehouseStaff", profile.Role);
        Assert.Equal("12345", profile.Phone);
        Assert.Matches(@"^WHS-\d{3}$", profile.EmployeeId);
        Assert.NotEqual("forged", profile.EmployeeId);
        Assert.NotEqual(profile.EmployeeId, before.EmployeeId);
        Assert.Empty(profile.AssignedZones);
        Assert.Empty(profile.ShiftHours);
        Assert.Equal("dark", profile.ThemePreference);
        Assert.False(profile.NotificationsEnabled);
        Assert.Equal(before, (await Load(other)).Profile);

        var item = (await Load(again)).Overview.Inventory.Single(i => i.Sku == "SKU-R25");
        const string path = Root + "inventory/SKU-R25/stock";
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (
                await again.PatchAsJsonAsync(
                    path,
                    new
                    {
                        item.StockQty,
                        item.Version,
                        isQuarantined = false,
                    }
                )
            ).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (
                await again.PatchAsJsonAsync(
                    path,
                    new
                    {
                        item.StockQty,
                        item.Version,
                        bin = "unknown",
                    }
                )
            ).StatusCode
        );
        var update = new
        {
            stockQty = 20,
            item.Version,
            bin = "C-R07-S03",
            zoneCode = "ZONE-C",
        };
        (await again.PatchAsJsonAsync(path, update)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Conflict, (await again.PatchAsJsonAsync(path, update)).StatusCode);
        var current = (await Load(manager)).Overview.Inventory.Single(i => i.Sku == item.Sku);
        Assert.Equal(20, current.StockQty);
        Assert.Equal("Bin C21", current.Bin);
        (
            await again.PostAsJsonAsync(
                Root + "adjustments",
                new
                {
                    item.Sku,
                    product = item.Name,
                    location = current.Bin,
                    recordedQty = 20,
                    countedQty = 19,
                    reason = "Missing items",
                    reportedBy = peer.UserName,
                }
            )
        ).EnsureSuccessStatusCode();
        var adjustment = Assert.Single((await Load(again)).Adjustments);
        Assert.Equal(owner.UserName, adjustment.ReportedBy);
        Assert.Empty((await Load(other)).Adjustments);
        var approval = Root + $"adjustments/{adjustment.Id}/approve";
        Assert.Equal(HttpStatusCode.Forbidden, (await again.PostAsync(approval, null)).StatusCode);
        (await manager.PostAsync(approval, null)).EnsureSuccessStatusCode();
        Assert.Equal("Approved", Assert.Single((await Load(again)).Adjustments).Status);

        var report = new
        {
            item.Sku,
            product = "Wrong item",
            type = "Damaged",
            source = "Stored stock",
            qty = 1,
            batch = item.BatchNumber,
            note = "Torn packaging",
            reportedBy = peer.UserName,
        };
        (await again.PostAsJsonAsync(Root + "exceptions", report)).EnsureSuccessStatusCode();
        var problem = Assert.Single((await Load(manager)).Exceptions);
        Assert.Equal(item.Name, problem.Product);
        Assert.Equal(owner.UserName, problem.ReportedBy);
        Assert.Empty((await Load(other)).Exceptions);
        Assert.Single((await Load(again)).Exceptions);
        Assert.Equal(
            HttpStatusCode.Forbidden,
            (
                await again.PostAsJsonAsync(Root + $"exceptions/{problem.Id}/resolve", new { text = "unauthorized" })
            ).StatusCode
        );
        var replenishment = await manager.PostAsJsonAsync(
            Root + "replenishment-requests",
            new { items = item.Name, quantities = "4 units" }
        );
        var linked = (await replenishment.Content.ReadFromJsonAsync<ReplenishmentRequestDto>())!.Id;
        var receipt = new
        {
            linkedReference = linked,
            supplierName = "Test supplier",
            lines = new[]
            {
                new
                {
                    item.Sku,
                    productName = item.Name,
                    receivedQty = 4,
                    orderedQty = 4,
                },
            },
        };
        const string receive = Root + "inbound-orders/receive";
        (await again.PostAsJsonAsync(receive, receipt)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.BadRequest, (await again.PostAsJsonAsync(receive, receipt)).StatusCode);
        Assert.Equal(23, (await Load(manager)).Overview.Inventory.Single(i => i.Sku == item.Sku).StockQty);
    }

    [Fact]
    public async Task OpenPoolApprovalIsClaimedByFirstStaffMemberWhoStartsPicking()
    {
        using var factory = new AuthenticationFactory();
        var claimer = await factory.CreateUserAsync("WarehouseStaff");
        var peer = await factory.CreateUserAsync("WarehouseStaff");
        var supervisor = await factory.CreateUserAsync("WarehouseManager");
        using var manager = await Login(factory, supervisor);
        using var staffA = await Login(factory, claimer);
        using var staffB = await Login(factory, peer);

        using (var scope = factory.Services.CreateScope())
        {
            await scope.ServiceProvider.GetRequiredService<WarehouseWorkspaceService>().EnsureBaselineSeededAsync(default);
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            await WarehouseWorkflowTestData.EnsureSeededAsync(db, default);
            foreach (var item in db.WarehouseStockItems)
            {
                item.ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddMonths(1));
                if (item.Sku == "SKU-M01") item.StockQty = 60;
            }
            await db.SaveChangesAsync();
        }

        (await manager.PostAsJsonAsync(Root + "requests/BREQ-1048/approve", new { assignedStaff = "@pool" })).EnsureSuccessStatusCode();
        var tasksA = (await Load(staffA)).PickingTasks.Where(t => t.RequestId == "BREQ-1048").ToList();
        var tasksB = (await Load(staffB)).PickingTasks.Where(t => t.RequestId == "BREQ-1048").ToList();
        Assert.Equal(3, tasksA.Count);
        Assert.Equal(3, tasksB.Count);

        var firstTask = tasksA[0];
        Assert.Equal(HttpStatusCode.NotFound, (await staffA.PostAsJsonAsync(Root + $"picking-tasks/{firstTask.Id}/confirm-qty", new { pickedQty = 1, firstTask.Barcode })).StatusCode);

        (await staffA.PostAsync(Root + $"picking-tasks/{firstTask.Id}/start", null)).EnsureSuccessStatusCode();
        var claimed = (await Load(manager)).PickingTasks.Single(t => t.Id == firstTask.Id);
        Assert.Equal("@" + claimer.UserName, claimed.AssignedStaff);
        Assert.Equal("In Progress", claimed.Status);
        Assert.DoesNotContain((await Load(staffB)).PickingTasks, t => t.Id == firstTask.Id);
        Assert.Equal(HttpStatusCode.NotFound, (await staffB.PostAsync(Root + $"picking-tasks/{firstTask.Id}/start", null)).StatusCode);
    }
}
