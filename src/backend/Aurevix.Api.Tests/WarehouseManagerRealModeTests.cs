using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Admin.Access;
using Aurevix.Api.Modules.Admin.MasterData;
using Aurevix.Api.Modules.Purchasing.Orders.Contracts;
using Aurevix.Api.Modules.Supplier;
using Aurevix.Api.Modules.Warehouse;
using Aurevix.Api.Modules.Warehouse.Contracts;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class WarehouseManagerRealModeTests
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
    public async Task EmptyWorkspaceIsReadOnlyAndAccountsOwnTheirProfilesAndPreferences()
    {
        using var factory = new AuthenticationFactory();
        var user = await factory.CreateUserAsync("WarehouseManager");
        var other = await factory.CreateUserAsync("WarehouseManager");
        await factory.MutateAsync(async (db, _) =>
        {
            var account = db.Users.Single(u => u.Id == user.Id);
            account.Email = "warehouse@example.test";
            account.NormalizedEmail = account.Email.ToUpperInvariant();
            account.EmailConfirmed = true;
            account.FullName = "Warehouse owner";
            await db.SaveChangesAsync();
        });
        using var anonymous = factory.NewClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.GetAsync(Root + "workspace")).StatusCode);
        using var wrong = await Login(factory, await factory.CreateUserAsync("BranchManager"));
        Assert.Equal(HttpStatusCode.Forbidden, (await wrong.GetAsync(Root + "workspace")).StatusCode);
        using var manager = await Login(factory, user);
        Assert.Equal(HttpStatusCode.Forbidden, (await manager.PostAsync(Root + "bootstrap-baseline", null)).StatusCode);
        var empty = await Load(manager);
        Assert.Empty(empty.Overview.Inventory);
        Assert.Empty(empty.Notifications);
        Assert.Empty(empty.Requests);
        Assert.Empty(empty.Staff);
        Assert.Empty(empty.Conversations);
        Assert.Equal("Warehouse owner", empty.Profile.DisplayName);
        Assert.Equal("warehouse@example.test", empty.Profile.Email);
        Assert.True(empty.Profile.IsActive);
        Assert.All(new[] { empty.Profile.JoinedDate, empty.Profile.ShiftHours,
            empty.Profile.FacilityCode, empty.Profile.Address, empty.Profile.Phone }, value => Assert.Empty(value));
        Assert.Matches(@"^WHM-\d{3}$", empty.Profile.EmployeeId);

        var report = await manager.GetFromJsonAsync<WarehouseReportsDto>(Root + "reports?period=Last%2030%20days");
        Assert.Equal(30, report!.MovementSeries.Count);
        Assert.Equal(0, report.TotalStockUnits);
        (await manager.GetAsync(Root + "kpi/dashboard")).EnsureSuccessStatusCode();
        await factory.MutateAsync((db, _) =>
        {
            Assert.Empty(db.WarehouseUserProfiles);
            Assert.Empty(db.WarehouseZones);
            Assert.Empty(db.WarehouseBranchRequests);
            return Task.CompletedTask;
        });

        Assert.Equal(HttpStatusCode.BadRequest, (await manager.PutAsJsonAsync(Root + "profile",
            new { displayName = "Invalid", email = "other@example.test" })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await manager.PutAsJsonAsync(Root + "profile",
            new { displayName = "Updated owner", age = "invalid" })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await manager.PutAsJsonAsync(Root + "preferences",
            new { themePreference = "invalid" })).StatusCode);
        const string samplePng = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
        (await manager.PutAsJsonAsync(Root + "profile", new
        {
            username = other.UserName, displayName = "Updated owner", employeeId = "invalid",
            phone = "01234", address = "Office", city = "Colombo", province = "Western Province",
            age = "31", joinedDate = "2024-02-01", role = "Admin", photo = samplePng,
        })).EnsureSuccessStatusCode();
        (await manager.PutAsJsonAsync(Root + "preferences", new { themePreference = "dark" })).EnsureSuccessStatusCode();
        (await manager.PutAsJsonAsync(Root + "preferences", new { notificationsEnabled = false })).EnsureSuccessStatusCode();
        using var again = await Login(factory, user);
        var saved = (await Load(again)).Profile;
        Assert.Equal("Updated owner", saved.DisplayName);
        Assert.Equal("WarehouseManager", saved.Role);
        Assert.Equal("warehouse@example.test", saved.Email);
        Assert.Equal(empty.Profile.EmployeeId, saved.EmployeeId);
        Assert.NotEqual("invalid", saved.EmployeeId);
        Assert.Equal("01234", saved.Phone);
        Assert.Equal("Office", saved.Address);
        Assert.Equal("Colombo", saved.City);
        Assert.Equal("Western Province", saved.Province);
        Assert.Equal("31", saved.Age);
        Assert.Equal("2024-02-01", saved.JoinedDate);
        Assert.Equal(samplePng, saved.Photo);
        Assert.Equal("dark", saved.ThemePreference);
        Assert.False(saved.NotificationsEnabled);

        (await again.PutAsJsonAsync(Root + "profile", new
        {
            displayName = "Updated owner", phone = "01234", address = "Office", city = "Colombo",
            province = "Western Province", age = "31", joinedDate = "2024-02-01", photo = "",
        })).EnsureSuccessStatusCode();
        Assert.Empty((await Load(again)).Profile.Photo);
        using var colleague = await Login(factory, other);
        var independent = (await Load(colleague)).Profile;
        Assert.Matches(@"^WHM-\d{3}$", independent.EmployeeId);
        Assert.NotEqual(saved.EmployeeId, independent.EmployeeId);
        Assert.Empty(independent.Email);
        Assert.Empty(independent.Phone);
        Assert.Equal("light", independent.ThemePreference);
        Assert.True(independent.NotificationsEnabled);
        await factory.MutateAsync((db, _) =>
        {
            var owner = db.Users.Single(u => u.Id == user.Id);
            Assert.True(owner.EmailConfirmed);
            Assert.Equal(saved.Email, owner.Email);
            Assert.Equal(saved.DisplayName, owner.FullName);
            return Task.CompletedTask;
        });

        // Newly provisioned WarehouseStaff users (including pending setup) appear in Staff Directory with real contact info
        var newStaff = await factory.CreateUserAsync("WarehouseStaff");
        await factory.MutateAsync(async (db, _) =>
        {
            var entity = db.Users.Single(u => u.Id == newStaff.Id);
            entity.FullName = "Nethmi Perera";
            entity.Email = "nethmi.staff@example.test";
            entity.NormalizedEmail = entity.Email.ToUpperInvariant();
            entity.PhoneNumber = "0779876543";
            entity.AccountSetup = Aurevix.Api.Auth.AccountSetupState.PasswordRequired;
            await db.SaveChangesAsync();
        });

        var withStaff = await Load(again);
        var staffEntry = Assert.Single(withStaff.Staff, s => s.Username == newStaff.UserName);
        Assert.Equal("Nethmi Perera", staffEntry.Name);
        Assert.Equal("nethmi.staff@example.test", staffEntry.Email);
        Assert.Equal("0779876543", staffEntry.Phone);
        Assert.Equal("On Duty", staffEntry.Status);
        Assert.NotNull(withStaff.StaffCounts);
        Assert.Equal(withStaff.Staff.Count, withStaff.StaffCounts.WarehouseStaff);
        Assert.Equal(2, withStaff.StaffCounts.WarehouseManagers);
        Assert.Equal(withStaff.StaffCounts.WarehouseManagers + withStaff.StaffCounts.WarehouseStaff, withStaff.StaffCounts.TotalStaff);
    }

    [Fact]
    public async Task LegacyHistoryAndRoleTargetedAlertsStayWithinTheirAudience()
    {
        using var factory = new AuthenticationFactory();
        var manager = await factory.CreateUserAsync("WarehouseManager");
        var staff = await factory.CreateUserAsync("WarehouseStaff");
        using var sender = await Login(factory, manager);
        using var recipient = await Login(factory, staff);
        using var outsider = await Login(factory, await factory.CreateUserAsync("WarehouseManager"));
        var alertId = Guid.NewGuid();
        await factory.MutateAsync(async (db, _) =>
        {
            db.WarehouseNotifications.Add(new WarehouseNotificationRecord { Id = alertId, TargetRole = "WarehouseManager" });
            await db.SaveChangesAsync();
        });
        Assert.Empty((await Load(recipient)).Notifications);
        Assert.Equal(HttpStatusCode.NotFound, (await recipient.DeleteAsync(Root + $"notifications/{alertId}")).StatusCode);
        (await recipient.PostAsync(Root + "notifications/read-all", null)).EnsureSuccessStatusCode();
        Assert.False(Assert.Single((await Load(sender)).Notifications).Read);
        var started = await sender.PostAsJsonAsync(Root + "chat/start", new { username = staff.UserName, name = "Spoof", role = "Admin" });
        started.EnsureSuccessStatusCode();
        var thread = Assert.Single((await Load(sender)).Conversations);
        Assert.Empty(thread.Messages);
        Assert.Equal(staff.UserName, thread.Name);
        Assert.Equal("Warehouse Staff", thread.Role);
        var path = Root + $"chat/{thread.Id}/messages";
        Assert.Equal(HttpStatusCode.NotFound, (await outsider.PostAsJsonAsync(path, new { body = "blocked" })).StatusCode);
        (await sender.PostAsJsonAsync(path, new { body = "Warehouse handover" })).EnsureSuccessStatusCode();
        Assert.Empty((await Load(outsider)).Conversations);
        Assert.Equal("Warehouse handover", Assert.Single(Assert.Single((await Load(recipient)).Conversations).Messages).Body);
    }

    [Fact]
    public async Task AdjustmentsValidateBalancesActorAndRoleAndCommitOnlyOnce()
    {
        using var factory = new AuthenticationFactory();
        using (var scope = factory.Services.CreateScope())
            await scope.ServiceProvider.GetRequiredService<WarehouseWorkspaceService>().EnsureBaselineSeededAsync(default);
        var owner = await factory.CreateUserAsync("WarehouseManager");
        using var manager = await Login(factory, owner);
        using var staff = await Login(factory, await factory.CreateUserAsync("WarehouseStaff"));
        var stock = (await Load(manager)).Overview.Inventory.Single(p => p.Sku == "SKU-R25");
        var request = new { stock.Sku, product = "forged", location = stock.ZoneName,
            recordedQty = stock.StockQty, countedQty = 30, reason = "Cycle count discrepancy", reportedBy = "fake" };
        var response = await manager.PostAsJsonAsync(Root + "adjustments", request);
        response.EnsureSuccessStatusCode();
        var adjustment = Assert.Single((await Load(manager)).Adjustments);
        Assert.Equal(owner.UserName, adjustment.ReportedBy);
        Assert.False(string.IsNullOrWhiteSpace(adjustment.ReportedByName));
        Assert.NotNull(adjustment.CreatedAtUtc);
        Assert.Equal(stock.Name, adjustment.Product);
        var path = Root + $"adjustments/{adjustment.Id}/approve";
        Assert.Equal(HttpStatusCode.Forbidden, (await staff.PostAsync(path, null)).StatusCode);
        (await manager.PostAsync(path, null)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.BadRequest, (await manager.PostAsync(path, null)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await manager.PostAsJsonAsync(Root + "adjustments", request)).StatusCode);
        Assert.Equal(30, (await Load(manager)).Overview.Inventory.Single(p => p.Sku == stock.Sku).StockQty);

        var historyResp = await manager.GetAsync($"{Root}inventory/{stock.Sku}/history");
        historyResp.EnsureSuccessStatusCode();
        var history = await historyResp.Content.ReadFromJsonAsync<List<WarehouseStockEntryDto>>();
        Assert.NotNull(history);
        Assert.Contains(history, h =>
            h.StockBefore == stock.StockQty &&
            h.StockAfter == 30 &&
            h.EntryType.StartsWith("Stock Correction", StringComparison.Ordinal) &&
            h.Actor.Contains("Checked by", StringComparison.Ordinal) &&
            h.Notes.Contains(adjustment.Id, StringComparison.Ordinal));

        // Legacy approved adjustment rows without a WarehouseStockEntries row must still appear in product history
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var entryRows = db.WarehouseStockEntries.Where(e => e.Sku == stock.Sku).ToList();
            db.WarehouseStockEntries.RemoveRange(entryRows);
            await db.SaveChangesAsync();
        }
        var backfillResp = await manager.GetAsync($"{Root}inventory/{stock.Sku}/history");
        backfillResp.EnsureSuccessStatusCode();
        var backfilled = await backfillResp.Content.ReadFromJsonAsync<List<WarehouseStockEntryDto>>();
        Assert.NotNull(backfilled);
        Assert.Contains(backfilled, h =>
            h.StockBefore == stock.StockQty &&
            h.StockAfter == 30 &&
            h.AddedQty == 30 - stock.StockQty &&
            h.EntryType.StartsWith("Stock Correction", StringComparison.Ordinal) &&
            h.Actor.Contains("Checked by", StringComparison.Ordinal) &&
            h.Actor.Contains("Approved by", StringComparison.Ordinal) &&
            h.Notes.Contains(adjustment.Id, StringComparison.Ordinal));
    }

    [Fact]
    public async Task RejectedAdjustmentCanBeEditedResubmittedOrDeletedByStaff()
    {
        using var factory = new AuthenticationFactory();
        using (var scope = factory.Services.CreateScope())
            await scope.ServiceProvider.GetRequiredService<WarehouseWorkspaceService>().EnsureBaselineSeededAsync(default);
        using var manager = await Login(factory, await factory.CreateUserAsync("WarehouseManager"));
        using var staff1 = await Login(factory, await factory.CreateUserAsync("WarehouseStaff"));
        using var staff2 = await Login(factory, await factory.CreateUserAsync("WarehouseStaff"));

        var stockA = (await Load(staff1)).Overview.Inventory.Single(p => p.Sku == "SKU-R25");
        var stockB = (await Load(staff1)).Overview.Inventory.First(p => p.Sku != "SKU-R25");

        var createResp = await staff1.PostAsJsonAsync(Root + "adjustments", new
        {
            stockA.Sku,
            product = stockA.Name,
            location = stockA.ZoneName,
            recordedQty = stockA.StockQty,
            countedQty = Math.Max(0, stockA.StockQty - 4),
            reason = "Supplier receipt vs box variance (Receipt: 40, Box: 36)",
        });
        createResp.EnsureSuccessStatusCode();
        var created = await createResp.Content.ReadFromJsonAsync<StockAdjustmentDto>();
        Assert.NotNull(created);

        // Staff cannot resubmit or delete while status is Pending Review
        Assert.Equal(HttpStatusCode.BadRequest, (await staff1.DeleteAsync(Root + $"adjustments/{created.Id}")).StatusCode);

        // Manager rejects it
        (await manager.PostAsync(Root + $"adjustments/{created.Id}/reject", null)).EnsureSuccessStatusCode();
        Assert.Equal("Rejected", (await Load(manager)).Adjustments.Single(a => a.Id == created.Id).Status);

        // Another staff user cannot edit/resubmit or delete staff1's rejected request
        var resubmitPayload = new
        {
            sku = stockB.Sku,
            product = stockB.Name,
            location = stockB.ZoneName,
            recordedQty = stockB.StockQty,
            countedQty = stockB.StockQty + 6,
            reason = "Supplier receipt vs box variance (Receipt: 30, Box: 36)",
        };
        Assert.Equal(HttpStatusCode.Forbidden, (await staff2.PutAsJsonAsync(Root + $"adjustments/{created.Id}/resubmit", resubmitPayload)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await staff2.DeleteAsync(Root + $"adjustments/{created.Id}")).StatusCode);

        // Owner staff edits Product, Receipt Qty and Box Qty and resubmits -> moves back to Pending Review
        var resubmitResp = await staff1.PutAsJsonAsync(Root + $"adjustments/{created.Id}/resubmit", resubmitPayload);
        resubmitResp.EnsureSuccessStatusCode();
        var resubmitted = await resubmitResp.Content.ReadFromJsonAsync<StockAdjustmentDto>();
        Assert.NotNull(resubmitted);
        Assert.Equal(created.Id, resubmitted.Id);
        Assert.Equal(stockB.Sku, resubmitted.Sku);
        Assert.Equal(stockB.StockQty + 6, resubmitted.CountedQty);
        Assert.Equal("Pending Review", resubmitted.Status);
        Assert.Equal("Pending Review", (await Load(manager)).Adjustments.Single(a => a.Id == created.Id).Status);

        // Reject again and permanently delete
        (await manager.PostAsync(Root + $"adjustments/{created.Id}/reject", null)).EnsureSuccessStatusCode();
        var deleteResp = await staff1.DeleteAsync(Root + $"adjustments/{created.Id}");
        deleteResp.EnsureSuccessStatusCode();
        Assert.DoesNotContain((await Load(manager)).Adjustments, a => a.Id == created.Id);

        // Database history preserves Submitted, Rejected, Resubmitted, Rejected, and Deleted events
        var staffWorkspace = await Load(staff1);
        Assert.NotNull(staffWorkspace.AdjustmentHistory);
        var events = staffWorkspace.AdjustmentHistory!.Where(h => h.AdjustmentCode == created.Id).ToList();
        Assert.Contains(events, h => h.ActionType == "Submitted" && h.Status == "Pending Review");
        Assert.Contains(events, h => h.ActionType == "Rejected" && h.Status == "Rejected");
        Assert.Contains(events, h => h.ActionType == "Resubmitted" && h.Status == "Pending Review");
        Assert.Contains(events, h => h.ActionType == "Deleted" && h.Status == "Rejected");
    }

    [Fact]
    public async Task ScannedInventoryIntakeRecordsPersistFullSpecsInDatabaseHistory()
    {
        using var factory = new AuthenticationFactory();
        using (var scope = factory.Services.CreateScope())
            await scope.ServiceProvider.GetRequiredService<WarehouseWorkspaceService>().EnsureBaselineSeededAsync(default);
        using var staff = await Login(factory, await factory.CreateUserAsync("WarehouseStaff"));

        var scanResp = await staff.PostAsJsonAsync(Root + "inventory/scan-add", new
        {
            sku = "SKU-TST-SCN",
            barcode = "4790123999888",
            name = "Highland Yoghurt 90g",
            category = "Dairy & Chilled Products",
            supplier = "Milco (Pvt) Ltd",
            zoneCode = "ZONE-D",
            locationCode = "D-R04-S03",
            stockQty = 24,
            reorderLevel = 10,
            batchNumber = "HY-209",
            expiryDate = "2027-06-15",
            unitPriceLkr = 110m,
            brandName = "Highland",
            manufacturer = "Milco (Pvt) Ltd",
            netWeight = "90g",
            variant = "Plain Set Yoghurt",
            countryOfRegistration = "Sri Lanka",
            department = "Vegetable and fresh foods department",
        });
        scanResp.EnsureSuccessStatusCode();

        var workspace = await Load(staff);
        Assert.NotNull(workspace.ScanIntakeHistory);
        var intake = Assert.Single(workspace.ScanIntakeHistory!, h => h.Sku == "SKU-TST-SCN");
        Assert.Equal("Highland Yoghurt 90g", intake.ProductName);
        Assert.Equal(24, intake.AddedQty);
        Assert.Equal("2027-06-15", intake.ExpiryDate);
        Assert.Equal("Highland", intake.BrandName);
        Assert.Equal("Milco (Pvt) Ltd", intake.Manufacturer);
        Assert.Equal("90g", intake.NetWeight);
        Assert.Equal("Plain Set Yoghurt", intake.Variant);
        Assert.Equal("Sri Lanka", intake.CountryOfRegistration);
        Assert.Equal("Vegetable and fresh foods department", intake.Department);
        Assert.Equal("HY-209", intake.BatchNumber);
        Assert.False(string.IsNullOrWhiteSpace(intake.Actor));
    }

    [Fact]
    public async Task ExceptionDispositionsSupportDisposalDeductStockAndPersistSeparately()
    {
        using var factory = new AuthenticationFactory();
        WarehouseStockItemDto targetItem;
        using (var scope = factory.Services.CreateScope())
        {
            var svc = scope.ServiceProvider.GetRequiredService<WarehouseWorkspaceService>();
            await svc.EnsureBaselineSeededAsync(default);
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var expiredItem = db.WarehouseStockItems.First(i => i.StockQty > 5);
            expiredItem.ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(-5));
            await db.SaveChangesAsync();
        }

        using var manager = await Login(factory, await factory.CreateUserAsync("WarehouseManager"));
        var initialWorkspace = await Load(manager);
        targetItem = initialWorkspace.Overview.Inventory.First(i => i.StockQty > 5);
        var originalQty = targetItem.StockQty;

        // Disposing expired stock saves into WarehouseExceptionDisposals and deducts StockQty in WarehouseStockItems
        var disposalResp = await manager.PostAsJsonAsync(Root + "exception-dispositions", new
        {
            dispositionType = "Disposal",
            exceptionId = $"AUTO-EXP-OD-{targetItem.Sku}",
            sku = targetItem.Sku,
            productName = targetItem.Name,
            qty = originalQty,
            originalUnitPriceLkr = 0m,
            discountPercent = 0,
            targetOrOrganization = "Certified Waste Contractor",
            reason = "Passed expiry date — unsafe for sale",
            notes = "Destroyed after manager audit",
            expiryDate = targetItem.ExpiryDate,
            measureLabel = $"{originalQty} units (custom measure)",
        });
        disposalResp.EnsureSuccessStatusCode();
        var disposed = await disposalResp.Content.ReadFromJsonAsync<ExceptionDispositionDto>();
        Assert.NotNull(disposed);
        Assert.Equal("Disposal", disposed.DispositionType);
        Assert.Equal("Disposed", disposed.Status);
        Assert.Equal($"{originalQty} units (custom measure)", disposed.MeasureLabel);
        Assert.StartsWith("DSP-", disposed.Id);

        var afterWorkspace = await Load(manager);
        var updatedStock = afterWorkspace.Overview.Inventory.Single(i => i.Sku == targetItem.Sku);
        Assert.Equal(0, updatedStock.StockQty);
        Assert.Contains(afterWorkspace.ExceptionDispositions!, d => d.Id == disposed.Id && d.DispositionType == "Disposal");

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            Assert.Contains(db.WarehouseExceptionDisposals, d => d.DisposalCode == disposed.Id && d.Sku == targetItem.Sku);
        }
    }

    [Fact]
    public async Task ExpiredExceptionApprovalDefersDeductionToExceptionRegisterHandling()
    {
        using var factory = new AuthenticationFactory();
        using (var scope = factory.Services.CreateScope())
            await scope.ServiceProvider.GetRequiredService<WarehouseWorkspaceService>().EnsureBaselineSeededAsync(default);
        using var staff = await Login(factory, await factory.CreateUserAsync("WarehouseStaff"));
        using var manager = await Login(factory, await factory.CreateUserAsync("WarehouseManager"));

        var target = (await Load(manager)).Overview.Inventory.First(i => i.StockQty > 10);
        var beforeQty = target.StockQty;

        // Staff reports expired batch -> Manager approves -> status becomes Approved without double-deducting yet
        var excResp = await staff.PostAsJsonAsync(Root + "exceptions", new CreateWarehouseExceptionInput
        {
            Sku = target.Sku,
            Product = target.Name,
            Type = "Expired",
            Source = "Within the Warehouse",
            Qty = 5,
            Unit = "units",
            Department = "Dry department",
            ExpiryDate = "2026-10-15",
            Note = "Expired batch found during bin audit.",
        });
        Assert.Equal(HttpStatusCode.Created, excResp.StatusCode);
        var created = await excResp.Content.ReadFromJsonAsync<ExceptionRecordDto>();
        Assert.NotNull(created);

        (await manager.PostAsync($"{Root}exceptions/{created.Id}/approve", null)).EnsureSuccessStatusCode();
        var afterApprove = await Load(manager);
        var approvedExc = Assert.Single(afterApprove.Exceptions, e => e.Id == created.Id);
        Assert.Equal("Approved", approvedExc.ManagerStatus);
        Assert.Equal(beforeQty, afterApprove.Overview.Inventory.Single(i => i.Sku == target.Sku).StockQty);

        // Manager handles approved exception in Exception Register -> Disposal deducts 5 units & sets Status = Resolved
        var disposeResp = await manager.PostAsJsonAsync(Root + "exception-dispositions", new
        {
            dispositionType = "Disposal",
            exceptionId = created.Id,
            sku = target.Sku,
            productName = target.Name,
            qty = 5,
            originalUnitPriceLkr = 0m,
            discountPercent = 0,
            targetOrOrganization = "Certified Waste Contractor",
            reason = "Passed expiry date — unsafe for sale",
            expiryDate = "2026-10-15",
            measureLabel = "5 units",
        });
        disposeResp.EnsureSuccessStatusCode();

        var afterDispose = await Load(manager);
        Assert.Equal(beforeQty - 5, afterDispose.Overview.Inventory.Single(i => i.Sku == target.Sku).StockQty);
        Assert.Equal("Resolved", afterDispose.Exceptions.Single(e => e.Id == created.Id).ManagerStatus);
    }

    [Fact]
    public async Task RequestDoesNotDispatchUntilEveryLineIsPackedAndCompleted()
    {
        using var factory = new AuthenticationFactory();
        using (var scope = factory.Services.CreateScope())
        {
            await scope.ServiceProvider.GetRequiredService<WarehouseWorkspaceService>().EnsureBaselineSeededAsync(default);
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            await WarehouseWorkflowSeeder.EnsureSeededAsync(db, default);
            foreach (var item in db.WarehouseStockItems) item.ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddMonths(1));
            // BREQ-1048 needs 30 units. Keep the initial shortage independent of demo stock levels.
            db.WarehouseStockItems.Single(item => item.Sku == "SKU-M01").StockQty = 24;
            await db.SaveChangesAsync();
        }
        using var client = await Login(factory, await factory.CreateUserAsync("WarehouseManager"));
        const string approval = Root + "requests/BREQ-1048/approve";
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsync(approval, null)).StatusCode);
        var pendingBeforeApprove = (await Load(client)).Requests.Single(r => r.Id == "BREQ-1048");
        Assert.Equal("Pending", pendingBeforeApprove.Status);
        Assert.Null(pendingBeforeApprove.ApprovedAt);
        Assert.Null(pendingBeforeApprove.ApprovedAtUtc);
        await factory.MutateAsync(async (db, _) =>
        {
            db.WarehouseStockItems.Single(i => i.Sku == "SKU-M01").StockQty = 60;
            await db.SaveChangesAsync();
        });
        (await client.PostAsync(approval, null)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsync(approval, null)).StatusCode);
        var afterApproveWorkspace = await Load(client);
        var approvedReq = afterApproveWorkspace.Requests.Single(r => r.Id == "BREQ-1048");
        Assert.False(string.IsNullOrWhiteSpace(approvedReq.ApprovedAt));
        Assert.NotNull(approvedReq.ApprovedAtUtc);
        var tasks = afterApproveWorkspace.PickingTasks.Where(item => item.RequestId == "BREQ-1048").ToList();
        Assert.Equal(3, tasks.Count);
        foreach (var task in tasks)
        {
            Assert.Null(task.StartedAt);
            Assert.Null(task.CompletedAt);
            var path = Root + $"picking-tasks/{task.Id}/";
            (await client.PostAsync(path + "start", null)).EnsureSuccessStatusCode();
            Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync(path + "confirm-qty",
                new { pickedQty = task.ApprovedQty + 1 })).StatusCode);
            (await client.PostAsJsonAsync(path + "confirm-qty", new { pickedQty = task.ApprovedQty })).EnsureSuccessStatusCode();
            foreach (var stage in new[] { "verify", "start-packing", "complete-packing", "ready-dispatch", "complete" })
                (await client.PostAsync(path + stage, null)).EnsureSuccessStatusCode();
            var afterTaskWorkspace = await Load(client);
            var completedTask = afterTaskWorkspace.PickingTasks.Single(t => t.Id == task.Id);
            Assert.False(string.IsNullOrWhiteSpace(completedTask.StartedAt));
            Assert.NotNull(completedTask.StartedAtUtc);
            Assert.False(string.IsNullOrWhiteSpace(completedTask.CompletedAt));
            Assert.NotNull(completedTask.CompletedAtUtc);
            Assert.False(string.IsNullOrWhiteSpace(completedTask.DispatchedAt));
            Assert.NotNull(completedTask.DispatchedAtUtc);
            Assert.Contains(afterTaskWorkspace.ApprovedRequestHistory!, h => h.RequestCode == "BREQ-1048");
            Assert.Contains(afterTaskWorkspace.CompletedDispatchHistory!, h => h.TaskCode == task.Id && h.RequestCode == "BREQ-1048");
            var reqState = afterTaskWorkspace.Requests.Single(r => r.Id == "BREQ-1048");
            Assert.Equal(task == tasks.Last() ? "Dispatched" : "Approved", reqState.Status);
            Assert.Equal(approvedReq.ApprovedAt, reqState.ApprovedAt);
            Assert.Equal(approvedReq.ApprovedAtUtc, reqState.ApprovedAtUtc);
        }
    }

    [Fact]
    public async Task TargetRevisionsUseServerDefinitionsAndStayPending()
    {
        using var factory = new AuthenticationFactory();
        using var manager = await Login(factory, await factory.CreateUserAsync("WarehouseManager"));
        Task<HttpResponseMessage> Submit(string code, decimal target, decimal proposed) =>
            manager.PostAsJsonAsync(Root + "kpi/revision-requests", new
            {
                kpiCode = code, kpiName = "Untrusted name", currentTarget = target, requestedTarget = proposed,
                reason = "Annual review",
            });
        Assert.Equal(HttpStatusCode.BadRequest, (await Submit("unknown", 99, 100)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Submit("inventory_accuracy", 1, 99)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Submit("inventory_accuracy", 99, 101)).StatusCode);
        (await Submit("inventory_accuracy", 99, 99.25m)).EnsureSuccessStatusCode();
        var saved = Assert.Single((await Load(manager)).KpiRevisionRequests!);
        Assert.Equal("Inventory Accuracy", saved.KpiName);
        Assert.Equal("Pending Audit", saved.Status);
    }

    [Fact]
    public async Task UnreleasedDraftCannotBeViewedOrReceived()
    {
        using var factory = new AuthenticationFactory();
        var owner = await factory.CreateUserAsync("WarehouseManager");
        var buyer = await factory.CreateUserAsync("PurchasingManager");
        await factory.MutateAsync(async (db, _) =>
        {
            db.PurchaseOrders.Add(new Aurevix.Api.Modules.Purchasing.Orders.PurchaseOrder
            {
                Id = Guid.NewGuid(), Reference = "PRIVATE-DRAFT", CreatedByUserId = buyer.Id,
                SupplierId = "vendor", SupplierNameSnapshot = "Supplier", WarehouseId = "WH_001",
                WarehouseNameSnapshot = "Central", Notes = "Private", CreatedAtUtc = DateTimeOffset.UtcNow,
                UpdatedAtUtc = DateTimeOffset.UtcNow,
            });
            await db.SaveChangesAsync();
        });
        using var manager = await Login(factory, owner);
        Assert.Empty((await Load(manager)).InboundPurchaseOrders!);
        var result = await manager.PostAsJsonAsync(Root + "inbound-orders/receive", new
        {
            linkedReference = "PRIVATE-DRAFT", supplierName = "Supplier",
            lines = new[] { new { sku = "SKU-R25", productName = "Rice", orderedQty = 4, receivedQty = 4 } },
        });
        Assert.Equal(HttpStatusCode.BadRequest, result.StatusCode);
        Assert.Empty((await Load(manager)).GoodsReceipts!);
    }

    [PostgresFact]
    public async Task PostgreSQLPartialReceiptsUseIssuedLinesRejectOverReceiptAndPersist()
    {
        using var factory = new AuthenticationFactory(postgres: true);
        var owner = await factory.CreateUserAsync("WarehouseManager");
        var supplier = await factory.CreateUserAsync("Supplier");
        using var buyer = await Login(factory, await factory.CreateUserAsync("PurchasingManager"));
        using var seller = await Login(factory, supplier);
        var site = new Location { Id = Guid.NewGuid(), Code = "WH_001", Name = "Central", Type = "Warehouse", Status = "Active" };
        var product = new Product { Id = Guid.NewGuid(), Name = "Rice", Category = new Category { Name = "Food" }, BaseUnit = new Unit { Name = "Pack" } };
        var sku = new ProductSku { Id = Guid.NewGuid(), ProductId = product.Id, Sku = "SKU-R25", NormalizedSku = "SKU-R25" };
        using (var scope = factory.Services.CreateScope())
            await scope.ServiceProvider.GetRequiredService<WarehouseWorkspaceService>().EnsureBaselineSeededAsync(default);
        await factory.MutateAsync(async (db, _) =>
        {
            db.AddRange(site, product, sku, new UserLocationAssignment
            {
                UserId = owner.Id, LocationId = site.Id, AssignedAtUtc = DateTimeOffset.UtcNow,
            });
            await db.SaveChangesAsync();
        });
        using var manager = await Login(factory, owner);
        (await manager.PutAsJsonAsync(Root + "profile", new { displayName = "Receiving lead" })).EnsureSuccessStatusCode();
        var draft = await buyer.PostAsJsonAsync("/api/purchasing/purchase-orders/drafts", new
        {
            supplierId = supplier.Id, warehouseId = site.Id, notes = "Buyer only",
            lines = new[] { new { productId = sku.Id, quantity = 8 } },
        });
        draft.EnsureSuccessStatusCode();
        var order = (await draft.Content.ReadFromJsonAsync<PurchaseOrderResponse>())!;
        Assert.Empty((await Load(manager)).InboundPurchaseOrders!);
        (await buyer.PostAsJsonAsync($"/api/purchasing/supplier-portal/orders/{order.Id}/release",
            new ReleaseInput(order.Revision, [12.50m]))).EnsureSuccessStatusCode();
        Assert.Empty((await Load(manager)).InboundPurchaseOrders!);
        (await seller.PostAsJsonAsync($"/api/supplier/orders/{order.Id}/response",
            new DecisionInput(1, "Accepted", ""))).EnsureSuccessStatusCode();
        var initial = await Load(manager);
        Assert.Null(initial.InboundPurchaseOrders!.Single().Notes);
        var balance = initial.Overview.Inventory.Single(item => item.Sku == "SKU-R25").StockQty;
        Task<HttpResponseMessage> Receive(int qty, string? reference = null) =>
            manager.PostAsJsonAsync(Root + "inbound-orders/receive", new
            {
                linkedReference = reference ?? order.Reference, supplierName = "ignored",
                lines = new[] { new { sku = "SKU-R25", productName = "ignored", orderedQty = 99, receivedQty = qty } },
            });
        Assert.Equal(HttpStatusCode.BadRequest, (await Receive(4, "unknown")).StatusCode);
        (await Receive(3)).EnsureSuccessStatusCode();
        var partial = await Load(manager);
        Assert.Contains(partial.InboundPurchaseOrders!, po => po.Reference == order.Reference && po.Status == "Partially Received");
        Assert.Equal(HttpStatusCode.BadRequest, (await Receive(6)).StatusCode);
        (await Receive(5)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.BadRequest, (await Receive(1)).StatusCode);
        using var again = await Login(factory, owner);
        var complete = await Load(again);
        Assert.Equal("Receiving lead", complete.Profile.DisplayName);
        Assert.Equal(balance + 8, complete.Overview.Inventory.Single(item => item.Sku == "SKU-R25").StockQty);
        Assert.Contains(complete.InboundPurchaseOrders!, po => po.Status == "Received" && po.Lines.Single().ReceivedQty == 8);
        Assert.Equal(2, complete.GoodsReceipts!.Count);
    }

    [Fact]
    public async Task ManagerPasswordChangeRevokesSessionAndRequiresFreshLogin()
    {
        using var factory = new AuthenticationFactory();
        var owner = await factory.CreateUserAsync("WarehouseManager");
        using var manager = await Login(factory, owner);
        var next = factory.Password + "9!";
        var path = "/api/auth/change-password";
        Assert.Equal(HttpStatusCode.BadRequest, (await manager.PostAsJsonAsync(path,
            new { currentPassword = next, newPassword = factory.Password })).StatusCode);
        (await manager.PostAsJsonAsync(path, new { currentPassword = factory.Password, newPassword = next })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Unauthorized, (await manager.GetAsync(Root + "workspace")).StatusCode);
        using var fresh = factory.NewClient();
        (await fresh.PostAsJsonAsync("/api/auth/login", new { username = owner.UserName, password = next })).EnsureSuccessStatusCode();
    }

    [Fact]
    public async Task ManagerCanInitializeStandardZonesIdempotentlyWithoutCreatingFakeStock()
    {
        using var factory = new AuthenticationFactory();
        var managerUser = await factory.CreateUserAsync("WarehouseManager");
        var staffUser = await factory.CreateUserAsync("WarehouseStaff");
        using var manager = await Login(factory, managerUser);
        using var staff = await Login(factory, staffUser);

        Assert.Equal(HttpStatusCode.Forbidden, (await staff.PostAsync(Root + "zones/initialize", null)).StatusCode);

        var first = await manager.PostAsync(Root + "zones/initialize", null);
        first.EnsureSuccessStatusCode();
        var zones = await first.Content.ReadFromJsonAsync<List<WarehouseZoneDto>>();
        Assert.NotNull(zones);
        Assert.Equal(10, zones.Count);
        Assert.Contains(zones, z => z.Code == "ZONE-B" && z.Name == "Zone B · Meat & Seafood");
        Assert.Contains(zones, z => z.Code == "ZONE-J" && z.Name == "Zone J · Other Products");
        Assert.All(zones, z => Assert.Equal(0, z.OccupiedPallets));

        var second = await manager.PostAsync(Root + "zones/initialize", null);
        second.EnsureSuccessStatusCode();
        var repeated = await second.Content.ReadFromJsonAsync<List<WarehouseZoneDto>>();
        Assert.Equal(10, repeated!.Count);

        var workspace = await Load(manager);
        Assert.Equal(10, workspace.Overview.Zones.Count);
        Assert.Empty(workspace.Overview.Inventory);
        Assert.Empty(workspace.Overview.ShelfLocations);

        Assert.Equal(HttpStatusCode.Forbidden, (await staff.PostAsync(Root + "sop/initialize", null)).StatusCode);
        (await manager.PostAsync(Root + "sop/initialize", null)).EnsureSuccessStatusCode();
        (await manager.PostAsync(Root + "sop/initialize", null)).EnsureSuccessStatusCode();

        var afterSop = await Load(manager);
        Assert.Equal(4, afterSop.SopScorecards.Count);
        Assert.Equal(7, afterSop.SopFindings.Count);
        Assert.Contains(afterSop.SopScorecards, s => s.Department == "Vegetable & Fresh Foods" && s.Score == "19");
        Assert.Contains(afterSop.SopScorecards, s => s.Department == "Dry department" && s.Score == "22");
        Assert.Contains(afterSop.SopScorecards, s => s.Department == "Meat & Seafood" && s.Score == "18");
        Assert.Contains(afterSop.SopScorecards, s => s.Department == "Hot Kitchen" && s.Score == "21");

        Assert.Equal(HttpStatusCode.Forbidden, (await staff.PostAsync(Root + "locations/initialize-catalog", null)).StatusCode);
        (await manager.PostAsync(Root + "locations/initialize-catalog", null)).EnsureSuccessStatusCode();
        (await manager.PostAsync(Root + "locations/initialize-catalog", null)).EnsureSuccessStatusCode();

        var afterCatalog = await Load(manager);
        Assert.Equal(10, afterCatalog.Overview.Zones.Count);
        Assert.All(afterCatalog.Overview.Zones, z => Assert.Equal(21, z.TotalShelves));
        Assert.Equal(210, afterCatalog.Overview.ShelfLocations.Count);
        Assert.Equal("A-R01-S01", afterCatalog.Overview.ShelfLocations[0].LocationCode);
        Assert.Equal("J-R07-S03", afterCatalog.Overview.ShelfLocations[^1].LocationCode);
        Assert.Equal(27, afterCatalog.Overview.Inventory.Count);
        Assert.Equal(210, afterCatalog.Overview.Summary.TotalShelves);
        Assert.Equal(25, afterCatalog.Overview.Summary.OccupiedShelves);
        Assert.Equal(185, afterCatalog.Overview.Summary.AvailableShelves);

        var scanCreate = await staff.PostAsJsonAsync(Root + "inventory/scan-add", new CreateScannedStockItemRequest
        {
            Sku = "SKU-SCAN-901",
            Barcode = "4790999888777",
            Name = "Scanned Coconut Milk 400ml",
            Category = "Grocery & Dry Products",
            Supplier = "Lanka Produce Co.",
            ZoneCode = "ZONE-C",
            LocationCode = "C-R07-S03",
            StockQty = 40,
            ReorderLevel = 15,
            BatchNumber = "SCN-01",
            ExpiryDate = "2027-09-30",
            UnitPriceLkr = 320m,
        });
        Assert.Equal(HttpStatusCode.Created, scanCreate.StatusCode);

        var duplicateScan = await staff.PostAsJsonAsync(Root + "inventory/scan-add", new CreateScannedStockItemRequest
        {
            Sku = "SKU-SCAN-902",
            Barcode = "4790999888777",
            Name = "Duplicate Barcode Item",
            ZoneCode = "ZONE-C",
            StockQty = 5,
        });
        Assert.Equal(HttpStatusCode.Conflict, duplicateScan.StatusCode);

        var afterScanAdd = await Load(manager);
        Assert.Equal(28, afterScanAdd.Overview.Inventory.Count);
        Assert.Equal("SKU-SCAN-901", afterScanAdd.Overview.Inventory[0].Sku);
        Assert.Contains(afterScanAdd.Overview.Inventory, i => i.Sku == "SKU-SCAN-901" && i.Barcode == "4790999888777" && i.StockQty == 40);
        Assert.Equal(26, afterScanAdd.Overview.Summary.OccupiedShelves);
        Assert.Equal(184, afterScanAdd.Overview.Summary.AvailableShelves);
        var updatedShelf = afterScanAdd.Overview.ShelfLocations.Single(s => s.LocationCode == "C-R07-S03");
        Assert.Equal("Occupied", updatedShelf.Status);
        Assert.Equal("Scanned Coconut Milk 400ml", updatedShelf.AssignedProductName);
        Assert.Equal(40, updatedShelf.AssignedProductQty);
        Assert.NotNull(updatedShelf.AssignedAtUtc);
        Assert.NotEmpty(updatedShelf.RecentEntries!);

        // Restocking an existing SKU via staff scan updates UpdatedAtUtc and promotes it above previous entries
        var existingR25 = afterScanAdd.Overview.Inventory.First(i => i.Sku == "SKU-R25");
        (await staff.PatchAsJsonAsync($"{Root}inventory/SKU-R25/stock", new UpdateWarehouseStockRequest
        {
            StockQty = existingR25.StockQty + 10,
            Bin = "C-R04-S02",
            ZoneCode = "ZONE-C",
            StaffStorageStatus = "Stored",
            Version = existingR25.Version,
        })).EnsureSuccessStatusCode();

        var afterRestock = await Load(manager);
        Assert.Equal("SKU-R25", afterRestock.Overview.Inventory[0].Sku);
        Assert.Equal("SKU-SCAN-901", afterRestock.Overview.Inventory[1].Sku);

        // Scanning/entering the exact same product again by name merges under one row & records history with price
        var repeatSameNameScan = await staff.PostAsJsonAsync(Root + "inventory/scan-add", new CreateScannedStockItemRequest
        {
            Sku = "SKU-AUTO-999",
            Barcode = "4790999888999",
            Name = "Scanned Coconut Milk 400ml",
            ZoneCode = "ZONE-C",
            LocationCode = "C-R07-S03",
            StockQty = 15,
            ReorderLevel = 15,
            ExpiryDate = "2027-10-15",
            UnitPriceLkr = 350m,
        });
        Assert.Equal(HttpStatusCode.Created, repeatSameNameScan.StatusCode);

        var afterRepeatMerge = await Load(manager);
        Assert.Equal(28, afterRepeatMerge.Overview.Inventory.Count);
        var mergedCoconut = afterRepeatMerge.Overview.Inventory.Single(i => i.Sku == "SKU-SCAN-901");
        Assert.Equal(55, mergedCoconut.StockQty);
        Assert.Equal(350m, mergedCoconut.UnitPriceLkr);
        Assert.Equal("SKU-SCAN-901", afterRepeatMerge.Overview.Inventory[0].Sku);

        var historyResp = await manager.GetAsync($"{Root}inventory/SKU-SCAN-901/history");
        historyResp.EnsureSuccessStatusCode();
        var history = await historyResp.Content.ReadFromJsonAsync<List<WarehouseStockEntryDto>>();
        Assert.NotNull(history);
        Assert.Equal(2, history.Count);
        Assert.Equal(15, history[0].AddedQty);
        Assert.Equal(350m, history[0].UnitPriceLkr);
        Assert.Equal(5250m, history[0].TotalPriceLkr);
        Assert.Equal(40, history[1].AddedQty);
        Assert.Equal(320m, history[1].UnitPriceLkr);

        // Only Warehouse Manager can change reorder level and status switches to Low Stock automatically
        Assert.Equal(HttpStatusCode.Forbidden, (await staff.PatchAsJsonAsync($"{Root}inventory/SKU-SCAN-901/reorder-level", new UpdateReorderLevelRequest
        {
            ReorderLevel = 60,
            Version = mergedCoconut.Version,
        })).StatusCode);

        var reorderResp = await manager.PatchAsJsonAsync($"{Root}inventory/SKU-SCAN-901/reorder-level", new UpdateReorderLevelRequest
        {
            ReorderLevel = 60,
            Version = mergedCoconut.Version,
        });
        reorderResp.EnsureSuccessStatusCode();
        var updatedReorderDto = await reorderResp.Content.ReadFromJsonAsync<WarehouseStockItemDto>();
        Assert.NotNull(updatedReorderDto);
        Assert.Equal(60, updatedReorderDto.ReorderLevel);
        Assert.Equal("Low Stock", updatedReorderDto.ManagerStatus);

        // Manager shelf edit (PATCH /locations/{id}) + Staff Assignments (Tasks, Relocations, Instructions) + KPI date filters
        var targetShelf = afterScanAdd.Overview.ShelfLocations.First(s => s.LocationCode == "A-R03-S02");
        Assert.Equal(HttpStatusCode.Forbidden, (await staff.PatchAsJsonAsync($"{Root}locations/{targetShelf.Id}", new UpdateShelfLocationRequest
        {
            Status = "Unavailable / Maintenance",
            AssignedStaff = "Maintenance",
            Version = targetShelf.Version,
        })).StatusCode);
        (await manager.PatchAsJsonAsync($"{Root}locations/{targetShelf.Id}", new UpdateShelfLocationRequest
        {
            Status = "Unavailable / Maintenance",
            AssignedStaff = "Maintenance Team",
            Version = targetShelf.Version,
        })).EnsureSuccessStatusCode();

        Assert.Equal(HttpStatusCode.Forbidden, (await staff.PostAsJsonAsync(Root + "staff-tasks", new CreateStaffTaskInput
        {
            Title = "Check Cold Room",
            Detail = "Verify chiller logs",
        })).StatusCode);
        (await manager.PostAsJsonAsync(Root + "staff-tasks", new CreateStaffTaskInput
        {
            Title = "Check Cold Room",
            Detail = "Verify chiller logs",
            Tone = "amber",
        })).EnsureSuccessStatusCode();

        Assert.Equal(HttpStatusCode.Forbidden, (await staff.PostAsJsonAsync(Root + "instructions", new CreateManagerInstructionInput
        {
            Title = "Quarantine Check",
            Product = "Keeri Samba Rice 5kg",
            Detail = "Inspect seals in Zone C",
        })).StatusCode);
        (await manager.PostAsJsonAsync(Root + "instructions", new CreateManagerInstructionInput
        {
            Title = "Quarantine Check",
            Product = "Keeri Samba Rice 5kg",
            Detail = "Inspect seals in Zone C",
            Tone = "red",
        })).EnsureSuccessStatusCode();

        Assert.Equal(HttpStatusCode.Forbidden, (await staff.PostAsJsonAsync(Root + "relocations", new CreateRelocationTaskInput
        {
            Sku = "SKU-SCAN-901",
            DestLocationCode = "B-R02-S03",
            Qty = 10,
            AssignedStaff = "@" + staffUser.UserName,
        })).StatusCode);
        (await manager.PostAsJsonAsync(Root + "relocations", new CreateRelocationTaskInput
        {
            Sku = "SKU-SCAN-901",
            DestLocationCode = "B-R02-S03",
            Qty = 10,
            AssignedStaff = "@" + staffUser.UserName,
        })).EnsureSuccessStatusCode();

        var staffWorkspace = await Load(staff);
        Assert.Contains(staffWorkspace.StaffTasks, t => t.Title == "Check Cold Room");
        Assert.Contains(staffWorkspace.Instructions, i => i.Title == "Quarantine Check");
        Assert.Contains(staffWorkspace.RelocationTasks, r => r.Sku == "SKU-SCAN-901" && r.Status == "Relocation requested");

        var excResp = await staff.PostAsJsonAsync(Root + "exceptions", new CreateWarehouseExceptionInput
        {
            Sku = "SKU-SCAN-901",
            Product = "Scanned Coconut Milk 400ml",
            Type = "Packaging tear",
            Qty = 2,
            Note = "Dented tins on arrival",
        });
        Assert.Equal(HttpStatusCode.Created, excResp.StatusCode);
        var createdExc = await excResp.Content.ReadFromJsonAsync<ExceptionRecordDto>();
        (await manager.PostAsJsonAsync($"{Root}exceptions/{createdExc!.Id}/notes", new ExceptionTextInput
        {
            Text = "Inspecting lot",
            Status = "Open",
            ActionRequired = "Quarantine 2 units",
        })).EnsureSuccessStatusCode();

        var afterExcNote = await Load(manager);
        var updatedExc = Assert.Single(afterExcNote.Exceptions, e => e.Id == createdExc.Id);
        Assert.Equal("Open", updatedExc.ManagerStatus);
        Assert.Equal("Quarantine 2 units", updatedExc.ActionRequired);

        (await manager.GetAsync(Root + "kpi/dashboard?preset=weekly")).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.BadRequest, (await manager.GetAsync(Root + "kpi/dashboard?preset=custom&from=2026-12-10&to=2026-12-01")).StatusCode);

        // Active WarehouseStaff users appear in Overview.LocationStaff and can be assigned when creating a new zone
        Assert.Contains(afterExcNote.Overview.LocationStaff!, s => s.Username == staffUser.UserName);
        var createZoneResp = await manager.PostAsJsonAsync(Root + "zones/locations", new CreateZoneWithLocationsRequest
        {
            ZoneName = "Spices & Condiments",
            TotalRacks = 2,
            ShelvesPerRack = 3,
            Temperature = "18°C Cool Dry",
            AssignedStaff = "@" + staffUser.UserName,
        });
        createZoneResp.EnsureSuccessStatusCode();
        var afterZoneK = await createZoneResp.Content.ReadFromJsonAsync<WarehouseOverviewDto>();
        Assert.NotNull(afterZoneK);
        var zoneK = Assert.Single(afterZoneK!.Zones, z => z.Code == "ZONE-K");
        Assert.Equal(6, zoneK.TotalShelves);
        Assert.Equal("18°C Cool Dry", zoneK.Temperature);
        var zoneKShelves = afterZoneK.ShelfLocations.Where(s => s.ZoneCode == "ZONE-K").ToList();
        Assert.Equal(6, zoneKShelves.Count);
        Assert.Equal("K-R01-S01", zoneKShelves[0].LocationCode);
        Assert.Equal("K-R02-S03", zoneKShelves[^1].LocationCode);
        var expectedStaffDisplay = string.IsNullOrWhiteSpace(staffUser.FullName) ? staffUser.UserName : staffUser.FullName;
        Assert.All(zoneKShelves, s => Assert.Equal(expectedStaffDisplay, s.AssignedStaff));
    }

    [Fact]
    public async Task StaffDamagedAndExpiredReportsLinkToManagerAndApproveOrRejectCorrectly()
    {
        using var factory = new AuthenticationFactory();
        using (var scope = factory.Services.CreateScope())
            await scope.ServiceProvider.GetRequiredService<WarehouseWorkspaceService>().EnsureBaselineSeededAsync(default);
        var staffUser = await factory.CreateUserAsync("WarehouseStaff");
        var mgrUser = await factory.CreateUserAsync("WarehouseManager");
        using var staff = await Login(factory, staffUser);
        using var manager = await Login(factory, mgrUser);

        var rice = (await Load(manager)).Overview.Inventory.Single(i => i.Sku == "SKU-R25");
        var initialStock = rice.StockQty;

        // 1. Staff reports Damaged Within the Warehouse (with Unit, Department, Reason)
        var damagedResp = await staff.PostAsJsonAsync(Root + "exceptions", new CreateWarehouseExceptionInput
        {
            Sku = rice.Sku,
            Product = rice.Name,
            Type = "Damaged",
            Source = "Within the Warehouse",
            Qty = 4,
            Unit = "kg",
            Department = "Dry department",
            Reason = "Packaging Damage",
            Batch = rice.BatchNumber,
            Note = "4 bags torn on bottom shelf.",
            Location = "Zone C · Grocery & Dry Products · Bin C02",
        });
        Assert.Equal(HttpStatusCode.Created, damagedResp.StatusCode);
        var damagedDto = await damagedResp.Content.ReadFromJsonAsync<ExceptionRecordDto>();
        Assert.NotNull(damagedDto);
        Assert.Equal("Within the Warehouse", damagedDto.Source);
        Assert.Equal("kg", damagedDto.Unit);
        Assert.Equal("Dry department", damagedDto.Department);
        Assert.Equal("Packaging Damage", damagedDto.Reason);
        Assert.False(string.IsNullOrWhiteSpace(damagedDto.ReportedByName));
        Assert.DoesNotContain("UTC", damagedDto.ReportedDate, StringComparison.OrdinalIgnoreCase);

        // Staff cannot approve or reject exceptions
        Assert.Equal(HttpStatusCode.Forbidden, (await staff.PostAsync($"{Root}exceptions/{damagedDto.Id}/approve", null)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await staff.PostAsync($"{Root}exceptions/{damagedDto.Id}/reject", null)).StatusCode);

        // Manager approves Damaged Within the Warehouse -> deducts stock & logs Stock Entry history
        (await manager.PostAsync($"{Root}exceptions/{damagedDto.Id}/approve", null)).EnsureSuccessStatusCode();
        var afterApprove = await Load(manager);
        var updatedRice = afterApprove.Overview.Inventory.Single(i => i.Sku == rice.Sku);
        Assert.Equal(initialStock - 4, updatedRice.StockQty);
        var approvedExc = Assert.Single(afterApprove.Exceptions, e => e.Id == damagedDto.Id);
        Assert.Equal("Approved", approvedExc.ManagerStatus);
        Assert.Equal("Approved", approvedExc.StaffStatus);
        var approvedDmgNotif = Assert.Single(afterApprove.Notifications, n => n.Title.Contains($"Exception {damagedDto.Id} Approved", StringComparison.Ordinal));
        Assert.Equal("adjustments:damaged", approvedDmgNotif.Page);

        var historyResp = await manager.GetAsync($"{Root}inventory/{rice.Sku}/history");
        historyResp.EnsureSuccessStatusCode();
        var history = await historyResp.Content.ReadFromJsonAsync<List<WarehouseStockEntryDto>>();
        Assert.NotNull(history);
        Assert.Contains(history, h =>
            h.AddedQty == -4 &&
            h.StockBefore == initialStock &&
            h.StockAfter == initialStock - 4 &&
            h.Notes.Contains(damagedDto.Id, StringComparison.Ordinal));

        // 2. Staff reports Expired By Supplier; Manager rejects -> stock remains unchanged
        var expiredResp = await staff.PostAsJsonAsync(Root + "exceptions", new CreateWarehouseExceptionInput
        {
            Sku = rice.Sku,
            Product = rice.Name,
            Type = "Expired",
            Source = "By Supplier",
            Qty = 3,
            Unit = "packs",
            Department = "Dry department",
            ExpiryDate = "2026-10-01",
            Note = "Delivered past best-before date.",
        });
        Assert.Equal(HttpStatusCode.Created, expiredResp.StatusCode);
        var expiredDto = await expiredResp.Content.ReadFromJsonAsync<ExceptionRecordDto>();
        Assert.NotNull(expiredDto);

        (await manager.PostAsJsonAsync($"{Root}exceptions/{expiredDto.Id}/reject", new ExceptionDecisionInput { Note = "Verified valid date." }))
            .EnsureSuccessStatusCode();
        var afterReject = await Load(manager);
        var rejectedExpNotif = Assert.Single(afterReject.Notifications, n => n.Title.Contains($"Exception {expiredDto.Id} Rejected", StringComparison.Ordinal));
        Assert.Equal("history:expired", rejectedExpNotif.Page);
        Assert.Equal(initialStock - 4, afterReject.Overview.Inventory.Single(i => i.Sku == rice.Sku).StockQty);
        var rejectedExc = Assert.Single(afterReject.Exceptions, e => e.Id == expiredDto.Id);
        Assert.Equal("Rejected", rejectedExc.ManagerStatus);
        Assert.Equal("Rejected", rejectedExc.StaffStatus);

        // 3. Manager approves write-off for expired inventory monitor item -> deducts exact qty in DB & writes History summary
        var writeOffResp = await manager.PostAsJsonAsync(Root + "exceptions/writeoff-expired", new WriteOffExpiredExceptionInput
        {
            Sku = rice.Sku,
            Qty = 2,
            ExpiryDate = "2026-11-26",
            Reason = "Expired Stock",
            Source = "Within the Warehouse",
        });
        writeOffResp.EnsureSuccessStatusCode();
        var writeOffDto = await writeOffResp.Content.ReadFromJsonAsync<ExceptionRecordDto>();
        Assert.NotNull(writeOffDto);
        Assert.Equal("Approved", writeOffDto.ManagerStatus);

        var afterWriteOff = await Load(manager);
        Assert.Equal(initialStock - 6, afterWriteOff.Overview.Inventory.Single(i => i.Sku == rice.Sku).StockQty);

        var afterHistoryResp = await manager.GetAsync($"{Root}inventory/{rice.Sku}/history");
        afterHistoryResp.EnsureSuccessStatusCode();
        var afterHistory = await afterHistoryResp.Content.ReadFromJsonAsync<List<WarehouseStockEntryDto>>();
        Assert.NotNull(afterHistory);
        Assert.Contains(afterHistory, h =>
            h.AddedQty == -2 &&
            h.StockBefore == initialStock - 4 &&
            h.StockAfter == initialStock - 6 &&
            h.Notes.Contains("Expired", StringComparison.OrdinalIgnoreCase) &&
            h.Notes.Contains(writeOffDto.Id, StringComparison.Ordinal));

        Assert.All(afterWriteOff.Overview.RecentLogs, log =>
        {
            Assert.False(string.IsNullOrWhiteSpace(log.EventCode));
            Assert.Matches("^(MOV|LOC)-\\d{3,}$", log.EventCode!);
        });
    }

    [Fact]
    public async Task DamagedProductDispositionRoutesToExceptionsAndRespectsSourceStockDeduction()
    {
        using var factory = new AuthenticationFactory();
        using (var scope = factory.Services.CreateScope())
            await scope.ServiceProvider.GetRequiredService<WarehouseWorkspaceService>().EnsureBaselineSeededAsync(default);
        var staffUser = await factory.CreateUserAsync("WarehouseStaff");
        var mgrUser = await factory.CreateUserAsync("WarehouseManager");
        using var staff = await Login(factory, staffUser);
        using var manager = await Login(factory, mgrUser);

        var initial = await Load(manager);
        var rice = initial.Overview.Inventory.Single(item => item.Sku == "SKU-R25");
        var initialStock = rice.StockQty;

        // 1. Damaged Inside Warehouse -> Disposition QuickDeal deducts stock once, marks Resolved, and adds disposition row
        var insideResp = await staff.PostAsJsonAsync(Root + "exceptions", new CreateWarehouseExceptionInput
        {
            Sku = rice.Sku,
            Product = rice.Name,
            Type = "Damaged",
            Source = "Within the Warehouse",
            Qty = 3,
            Unit = "units",
            Department = "Dry department",
            Note = "Torn inner sacks found in bay.",
        });
        Assert.Equal(HttpStatusCode.Created, insideResp.StatusCode);
        var insideExc = await insideResp.Content.ReadFromJsonAsync<ExceptionRecordDto>();
        Assert.NotNull(insideExc);

        var qdResp = await manager.PostAsJsonAsync(Root + "exception-dispositions", new CreateExceptionDispositionInput
        {
            DispositionType = "QuickDeal",
            ExceptionId = insideExc.Id,
            Sku = rice.Sku,
            ProductName = rice.Name,
            Qty = 3,
            OriginalUnitPriceLkr = rice.UnitPriceLkr,
            DiscountPercent = 30,
            TargetOrOrganization = "Moratuwa Branch (BR-001)",
            Reason = "Minor packaging damage clearance",
            MeasureLabel = "3 units",
            DeductWarehouseStock = true,
        });
        Assert.Equal(HttpStatusCode.OK, qdResp.StatusCode);
        var qdDto = await qdResp.Content.ReadFromJsonAsync<ExceptionDispositionDto>();
        Assert.NotNull(qdDto);
        Assert.Equal("QuickDeal", qdDto.DispositionType);

        var afterInside = await Load(manager);
        Assert.Equal(initialStock - 3, afterInside.Overview.Inventory.Single(i => i.Sku == rice.Sku).StockQty);
        var resolvedInside = Assert.Single(afterInside.Exceptions, e => e.Id == insideExc.Id);
        Assert.Equal("Resolved", resolvedInside.ManagerStatus);
        Assert.Equal("Resolved", resolvedInside.StaffStatus);
        Assert.NotNull(afterInside.ExceptionDispositions);
        Assert.Contains(afterInside.ExceptionDispositions, d => d.Id == qdDto.Id && d.ExceptionId == insideExc.Id);

        // 2. Damaged by Supplier -> Disposition Disposal works even when qty > stock and leaves warehouse shelf stock unchanged
        var supplierResp = await staff.PostAsJsonAsync(Root + "exceptions", new CreateWarehouseExceptionInput
        {
            Sku = rice.Sku,
            Product = rice.Name,
            Type = "Damaged",
            Source = "By Supplier",
            Qty = initialStock + 50,
            Unit = "units",
            Department = "Dry department",
            Note = "Crushed supplier pallet rejected on dock.",
        });
        Assert.Equal(HttpStatusCode.Created, supplierResp.StatusCode);
        var supplierExc = await supplierResp.Content.ReadFromJsonAsync<ExceptionRecordDto>();
        Assert.NotNull(supplierExc);

        var dispResp = await manager.PostAsJsonAsync(Root + "exception-dispositions", new CreateExceptionDispositionInput
        {
            DispositionType = "Disposal",
            ExceptionId = supplierExc.Id,
            Sku = rice.Sku,
            ProductName = rice.Name,
            Qty = initialStock + 50,
            OriginalUnitPriceLkr = 0,
            DiscountPercent = 0,
            TargetOrOrganization = "Certified Waste Contractor",
            Reason = "Damaged / unsealed packaging beyond recovery",
            Notes = "Supplier damaged batch quarantined at receiving dock.",
            MeasureLabel = $"{initialStock + 50} units",
            DeductWarehouseStock = false,
        });
        Assert.Equal(HttpStatusCode.OK, dispResp.StatusCode);
        var dispDto = await dispResp.Content.ReadFromJsonAsync<ExceptionDispositionDto>();
        Assert.NotNull(dispDto);
        Assert.Equal("Disposal", dispDto.DispositionType);

        var afterSupplier = await Load(manager);
        Assert.Equal(initialStock - 3, afterSupplier.Overview.Inventory.Single(i => i.Sku == rice.Sku).StockQty);
        var resolvedSupplier = Assert.Single(afterSupplier.Exceptions, e => e.Id == supplierExc.Id);
        Assert.Equal("Resolved", resolvedSupplier.ManagerStatus);
        Assert.NotNull(afterSupplier.ExceptionDispositions);
        Assert.Contains(afterSupplier.ExceptionDispositions, d => d.Id == dispDto.Id && d.ExceptionId == supplierExc.Id);

        // 3. Approve first -> Skip disposition -> Complete disposition later WITHOUT double-deducting warehouse stock
        var approveFirstResp = await staff.PostAsJsonAsync(Root + "exceptions", new CreateWarehouseExceptionInput
        {
            Sku = rice.Sku,
            Product = rice.Name,
            Type = "Damaged",
            Source = "Within the Warehouse",
            Qty = 2,
            Unit = "units",
            Department = "Dry department",
            Note = "Damaged bags set aside before disposition.",
        });
        Assert.Equal(HttpStatusCode.Created, approveFirstResp.StatusCode);
        var approveFirstExc = await approveFirstResp.Content.ReadFromJsonAsync<ExceptionRecordDto>();
        Assert.NotNull(approveFirstExc);

        (await manager.PostAsJsonAsync($"{Root}exceptions/{approveFirstExc.Id}/approve", new ExceptionDecisionInput { Note = "Approved before disposition." }))
            .EnsureSuccessStatusCode();
        var afterOnlyApprove = await Load(manager);
        Assert.Equal(initialStock - 5, afterOnlyApprove.Overview.Inventory.Single(i => i.Sku == rice.Sku).StockQty);
        Assert.Equal("Approved", Assert.Single(afterOnlyApprove.Exceptions, e => e.Id == approveFirstExc.Id).ManagerStatus);
        Assert.NotNull(afterOnlyApprove.ExceptionDecisionHistory);
        Assert.Contains(afterOnlyApprove.ExceptionDecisionHistory, h =>
            h.ExceptionCode == approveFirstExc.Id &&
            h.IssueCategory == "Damaged" &&
            h.DecisionStatus == "Approved");

        var laterDispResp = await manager.PostAsJsonAsync(Root + "exception-dispositions", new CreateExceptionDispositionInput
        {
            DispositionType = "Charity",
            ExceptionId = approveFirstExc.Id,
            Sku = rice.Sku,
            ProductName = rice.Name,
            Qty = 2,
            OriginalUnitPriceLkr = 0,
            DiscountPercent = 0,
            TargetOrOrganization = "Colombo Food Bank",
            Notes = "Delivered later after initial skip.",
            MeasureLabel = "2 units",
            DeductWarehouseStock = false,
        });
        Assert.Equal(HttpStatusCode.OK, laterDispResp.StatusCode);
        var afterLaterDisp = await Load(manager);
        Assert.Equal(initialStock - 5, afterLaterDisp.Overview.Inventory.Single(i => i.Sku == rice.Sku).StockQty);
        Assert.Equal("Resolved", Assert.Single(afterLaterDisp.Exceptions, e => e.Id == approveFirstExc.Id).ManagerStatus);
        Assert.NotNull(afterLaterDisp.ExceptionDecisionHistory);
        Assert.Contains(afterLaterDisp.ExceptionDecisionHistory, h =>
            h.ExceptionCode == approveFirstExc.Id &&
            h.IssueCategory == "Damaged" &&
            h.DecisionStatus == "Approved");
    }

    [Fact]
    public async Task HomePrioritiesLinkToLowStockBranchRequestsInboundOrdersAndExceptionRegister()
    {
        using var factory = new AuthenticationFactory();
        var user = await factory.CreateUserAsync("WarehouseManager");
        using var manager = await Login(factory, user);
        await factory.MutateAsync(async (db, _) =>
        {
            var zone = new WarehouseZone
            {
                Id = Guid.NewGuid(),
                WarehouseCode = "WH_001",
                Code = "ZONE-A",
                NormalizedCode = "ZONE-A",
                Name = "Zone A · Fruits",
                Category = "Fruits",
                Emoji = "🍎",
                TotalCapacity = 100,
                OccupiedPallets = 10,
                Temperature = "4°C",
                Aisles = "A1",
                AssignedStaff = "Staff",
                Status = "Normal",
                Description = "Zone",
            };
            db.WarehouseZones.Add(zone);
            db.WarehouseStockItems.Add(new WarehouseStockItem
            {
                Id = Guid.NewGuid(),
                WarehouseCode = "WH_001",
                Sku = "SKU-LOW1",
                NormalizedSku = "SKU-LOW1",
                Barcode = "4790001001001",
                Name = "Low Stock Mango",
                Category = "Fruits",
                ZoneId = zone.Id,
                Rack = "A-R01",
                Bin = "Bin A01",
                StockQty = 3,
                ReorderLevel = 10,
                ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(5)),
                Supplier = "Highland Farms",
                Version = 1,
            });
            db.WarehouseBranchRequests.Add(new WarehouseBranchRequest
            {
                Id = Guid.NewGuid(),
                WarehouseCode = "WH_001",
                RequestCode = "BREQ-HOME-1",
                BranchName = "Moratuwa Branch",
                BranchCode = "BR-01",
                RequestedDateLabel = "Today",
                TotalUnits = 5,
                Priority = "High",
                Status = "Pending",
                DestinationBay = "Bay 1",
                Remarks = "",
                CreatedAtUtc = DateTimeOffset.UtcNow,
            });
            db.WarehouseAuditLogs.AddRange(
                new WarehouseAuditLog
                {
                    Id = Guid.NewGuid(),
                    WarehouseCode = "WH_001",
                    Type = "Receipt",
                    Reference = "RCV-TODAY",
                    Detail = "Received today",
                    Actor = "Staff",
                    Location = "Zone A",
                    CreatedAtUtc = DateTimeOffset.UtcNow,
                },
                new WarehouseAuditLog
                {
                    Id = Guid.NewGuid(),
                    WarehouseCode = "WH_001",
                    Type = "Dispatch",
                    Reference = "DSP-YESTERDAY",
                    Detail = "Dispatched yesterday",
                    Actor = "Staff",
                    Location = "Bay 1",
                    CreatedAtUtc = DateTimeOffset.UtcNow.AddDays(-2),
                });
            await db.SaveChangesAsync();
        });

        var workspace = await Load(manager);
        Assert.NotNull(workspace.HomePriorities);
        Assert.Equal(4, workspace.HomePriorities.Count);

        var lowStock = Assert.Single(workspace.HomePriorities, p => p.Key == "low-stock");
        Assert.Equal(1, lowStock.Count);
        Assert.Equal("inventory", lowStock.TargetPage);
        Assert.Equal("inventory-table", lowStock.TargetSection);
        Assert.Equal("Low Stock", lowStock.TargetFilter);

        var branchRequests = Assert.Single(workspace.HomePriorities, p => p.Key == "branch-requests");
        Assert.Equal(1, branchRequests.Count);
        Assert.Equal("requests", branchRequests.TargetPage);
        Assert.Equal("requests-incoming", branchRequests.TargetSection);

        var inboundOrders = Assert.Single(workspace.HomePriorities, p => p.Key == "inbound-orders");
        Assert.Equal("requests", inboundOrders.TargetPage);
        Assert.Equal("requests-inbound", inboundOrders.TargetSection);

        var exceptions = Assert.Single(workspace.HomePriorities, p => p.Key == "exceptions");
        Assert.Equal(1, exceptions.Count);
        Assert.Equal("exceptions", exceptions.TargetPage);
        Assert.Equal("exceptions-register", exceptions.TargetSection);

        Assert.NotNull(workspace.HomeSupportingMetrics);
        Assert.Equal(1, workspace.HomeSupportingMetrics.TodayMovementsCount);
        Assert.Equal(1, workspace.HomeSupportingMetrics.BranchesServedCount);
        Assert.Equal("history:history-movements", workspace.HomeSupportingMetrics.MovementsTarget);
        Assert.Equal("chat:private-chat", workspace.HomeSupportingMetrics.QuickChatTarget);
        Assert.Equal("requests:requests-dispatched", workspace.HomeSupportingMetrics.BranchesServedTarget);

        Assert.NotNull(workspace.HomeKpiCards);
        Assert.Equal(
            new[] { ("total-skus", "All"), ("in-stock", "In Stock"), ("low-stock", "Low Stock"), ("out-of-stock", "Out of Stock") },
            workspace.HomeKpiCards.Select(c => (c.Key, c.TargetFilter)).ToArray());
        Assert.All(workspace.HomeKpiCards, c =>
        {
            Assert.Equal("inventory", c.TargetPage);
            Assert.Equal("inventory-table", c.TargetSection);
        });

        Assert.NotNull(workspace.InventoryOperations);
        Assert.Equal(
            new[]
            {
                ("request-stock", "Request Stock", "requests", "requests-replenishment"),
                ("stock-correction", "Stock Correction", "adjustments", "adjustments-corrections"),
                ("storage-locations", "Storage Locations", "locations", "locations-zones"),
            },
            workspace.InventoryOperations.Select(o => (o.Key, o.Title, o.TargetPage, o.TargetSection)).ToArray());
    }

    [Fact]
    public async Task ManagerCanInspectLiveDutiesAndPersistStaffDutySchedules()
    {
        using var factory = new AuthenticationFactory();
        using (var scope = factory.Services.CreateScope())
            await scope.ServiceProvider.GetRequiredService<WarehouseWorkspaceService>().EnsureBaselineSeededAsync(default);

        var managerUser = await factory.CreateUserAsync("WarehouseManager");
        var staffUser = await factory.CreateUserAsync("WarehouseStaff");
        await factory.MutateAsync(async (db, _) =>
        {
            var entity = db.Users.Single(u => u.Id == staffUser.Id);
            entity.FullName = "Gayan Sooriyabandara";
            var zoneA = db.WarehouseZones.First(z => z.Code == "ZONE-A");
            var shelf = db.WarehouseShelfLocations.First(s => s.ZoneId == zoneA.Id);
            shelf.AssignedStaff = "Gayan Sooriyabandara";

            db.WarehousePickingTasks.Add(new WarehousePickingTask
            {
                Id = Guid.NewGuid(),
                WarehouseCode = "WH_001",
                TaskCode = "PKL-9901-01",
                RequestCode = "BREQ-9901",
                BranchName = "Moratuwa Branch",
                BranchCode = "BR_001",
                Department = zoneA.Name,
                AssignedStaff = "@" + staffUser.UserName!,
                ProductName = "Fresh Red Tomatoes 1kg",
                Sku = "SKU-FV-001",
                Barcode = "890103011111",
                BatchNumber = "FV-101",
                ExpiryDate = "2027-03-01",
                StorageLocation = zoneA.Name,
                RackShelf = "Rack 01 · Bin A01",
                ApprovedQty = 10,
                PickedQty = 0,
                RemainingQty = 10,
                Status = "Pending",
                Progress = 0,
                FefoCompliant = true,
            });

            await db.SaveChangesAsync();
        });

        using var manager = await Login(factory, managerUser);
        using var staff = await Login(factory, staffUser);

        var initialWorkspace = await Load(manager);
        var gayanSchedule = Assert.Single(initialWorkspace.StaffDutySchedules!, s => s.Username == staffUser.UserName);
        Assert.Equal("Gayan Sooriyabandara", gayanSchedule.Name);
        Assert.Contains(gayanSchedule.LiveDuties, d => d.SourcePage == "Requests & Picking" && d.Summary.Contains("PKL-9901-01"));
        Assert.Contains(gayanSchedule.LiveDuties, d => d.SourcePage == "Storage Locations");

        var staffForbidden = await staff.PutAsJsonAsync(Root + $"staff/{staffUser.UserName}/duty-schedule", new
        {
            workingHours = "06:00 AM - 02:00 PM",
            workDaysPerWeek = 6,
            workingDays = new[] { "Mon", "Tue", "Wed", "Thu", "Fri", "Sat" },
            assignedDuties = new[] { "Unauthorized edit" },
        });
        Assert.Equal(HttpStatusCode.Forbidden, staffForbidden.StatusCode);

        var invalidDays = await manager.PutAsJsonAsync(Root + $"staff/{staffUser.UserName}/duty-schedule", new
        {
            workingHours = "06:00 AM - 02:00 PM",
            workDaysPerWeek = 1,
            workingDays = new[] { "InvalidDay" },
            assignedDuties = new[] { "Morning Receiving" },
        });
        Assert.Equal(HttpStatusCode.BadRequest, invalidDays.StatusCode);

        var saveResponse = await manager.PutAsJsonAsync(Root + $"staff/{staffUser.UserName}/duty-schedule", new
        {
            workingHours = "06:00 AM - 02:00 PM",
            workDaysPerWeek = 6,
            workingDays = new[] { "Mon", "Tue", "Wed", "Thu", "Fri", "Sat" },
            assignedDuties = new[] { "Inbound Produce Inspection", "Zone A Chiller Audit" },
        });
        saveResponse.EnsureSuccessStatusCode();
        var updatedDto = await saveResponse.Content.ReadFromJsonAsync<StaffDutyScheduleDto>();
        Assert.NotNull(updatedDto);
        Assert.Equal("06:00 AM - 02:00 PM", updatedDto.WorkingHours);
        Assert.Equal(6, updatedDto.WorkDaysPerWeek);
        Assert.Equal(new[] { "Mon", "Tue", "Wed", "Thu", "Fri", "Sat" }, updatedDto.WorkingDays);
        Assert.Equal(new[] { "Inbound Produce Inspection", "Zone A Chiller Audit" }, updatedDto.AssignedDuties);

        var reloaded = await Load(manager);
        var persisted = Assert.Single(reloaded.StaffDutySchedules!, s => s.Username == staffUser.UserName);
        Assert.Equal("06:00 AM - 02:00 PM", persisted.WorkingHours);
        Assert.Equal(6, persisted.WorkDaysPerWeek);
        Assert.Equal(new[] { "Inbound Produce Inspection", "Zone A Chiller Audit" }, persisted.AssignedDuties);
    }
}
