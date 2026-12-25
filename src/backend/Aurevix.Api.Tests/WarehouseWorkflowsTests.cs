using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Admin.MasterData;
using Aurevix.Api.Modules.Branch;
using Aurevix.Api.Modules.Warehouse;
using Aurevix.Api.Modules.Warehouse.Contracts;
using Aurevix.Api.Modules.Warehouse.Kpi;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class WarehouseWorkflowsTests
{
    [Fact]
    public async Task EndToEndWarehouseManagerAndStaffWorkflowsPersistAndFeedLiveKpi()
    {
        using var factory = new AuthenticationFactory();
        using (var scope = factory.Services.CreateScope())
        {
            var workspace = scope.ServiceProvider.GetRequiredService<WarehouseWorkspaceService>();
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            await workspace.EnsureBaselineSeededAsync(CancellationToken.None);
            await WarehouseWorkflowTestData.EnsureSeededAsync(db, CancellationToken.None);
            // The fictional baseline has insufficient milk and fixed expiry dates.
            foreach (var item in db.WarehouseStockItems)
            {
                item.ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddMonths(1));
                if (item.Sku == "SKU-M01")
                    item.StockQty = 60;
            }
            await db.SaveChangesAsync();
        }

        var managerUser = await factory.CreateUserAsync("WarehouseManager");
        var staffUser = await factory.CreateUserAsync("WarehouseStaff");
        await factory.MutateAsync(
            async (db, _) =>
            {
                db.WarehouseRelocationTasks.Single(r => r.TaskCode == "REL-201").AssignedStaff =
                    "@" + staffUser.UserName;
                db.WarehouseSopFindings.Single(f => f.FindingCode == "SOP-F-02").AssignedStaff =
                    "@" + staffUser.UserName;
                await db.SaveChangesAsync();
            }
        );

        using var managerClient = factory.NewClient();
        using var staffClient = factory.NewClient();

        await AuthenticateAsync(factory, managerClient, managerUser);
        await AuthenticateAsync(factory, staffClient, staffUser);

        // 1. Both roles load full workspace
        var mgrWs = await managerClient.GetFromJsonAsync<WarehouseFullWorkspaceDto>("/api/warehouse/workspace");
        Assert.NotNull(mgrWs);
        Assert.NotEmpty(mgrWs.Requests);
        Assert.NotEmpty(mgrWs.SopScorecards);
        Assert.NotEmpty(mgrWs.Staff);
        Assert.NotEmpty(mgrWs.Exceptions);

        // 2. Phase 2: Manager approves BREQ-1048 -> deducts stock & generates picking tasks
        var beforeRice = mgrWs.Overview.Inventory.Single(i => i.Sku == "SKU-R25").StockQty;
        var approveResp = await managerClient.PostAsync("/api/warehouse/requests/BREQ-1048/approve", null);
        Assert.Equal(HttpStatusCode.NoContent, approveResp.StatusCode);

        // EF does not guarantee the order of the request's item collection.
        var approved = await managerClient.GetFromJsonAsync<WarehouseFullWorkspaceDto>("/api/warehouse/workspace");
        var rice = Assert.Single(approved!.PickingTasks, item =>
            item.RequestId == "BREQ-1048" && item.Sku == "SKU-R25"
        );
        (
            await managerClient.PostAsJsonAsync(
                $"/api/warehouse/picking-tasks/{rice.Id}/assign",
                new { staffName = "@" + staffUser.UserName }
            )
        ).EnsureSuccessStatusCode();
        var pickResp = await staffClient.PostAsJsonAsync(
            $"/api/warehouse/picking-tasks/{rice.Id}/confirm-qty",
            new ConfirmPickedQtyInput { PickedQty = 40, Barcode = rice.Barcode }
        );
        Assert.Equal(HttpStatusCode.NoContent, pickResp.StatusCode);

        var relocResp = await staffClient.PostAsync("/api/warehouse/relocations/REL-201/confirm", null);
        Assert.Equal(HttpStatusCode.NoContent, relocResp.StatusCode);

        // 3. Phase 3: Staff creates exception, Manager resolves; Staff submits SOP evidence, Manager signs off
        var excCreate = await staffClient.PostAsJsonAsync(
            "/api/warehouse/exceptions",
            new CreateWarehouseExceptionInput
            {
                Sku = "SKU-TEA",
                Product = "Zesta Premium BOPF Tea 200g",
                Type = "Damaged",
                Source = "Stored stock",
                Severity = "Medium",
                Qty = 3,
                Batch = "T-992",
                Note = "Torn carton on shelf",
                Location = "Zone G / Bin G01",
            }
        );
        Assert.Equal(HttpStatusCode.Created, excCreate.StatusCode);
        var createdExc = await excCreate.Content.ReadFromJsonAsync<ExceptionRecordDto>();
        Assert.NotNull(createdExc);

        var excResolve = await managerClient.PostAsJsonAsync(
            $"/api/warehouse/exceptions/{createdExc.Id}/resolve",
            new ExceptionTextInput { Text = "Repacked and cleared." }
        );
        Assert.Equal(HttpStatusCode.NoContent, excResolve.StatusCode);

        var sopEvidence = await staffClient.PostAsJsonAsync(
            "/api/warehouse/sop/findings/SOP-F-02/evidence",
            new SubmitSopEvidenceInput { EvidenceNote = "Drip tray cleaned and sanitized." }
        );
        Assert.Equal(HttpStatusCode.NoContent, sopEvidence.StatusCode);

        var sopSignoff = await managerClient.PostAsync("/api/warehouse/sop/findings/SOP-F-02/sign-off", null);
        Assert.Equal(HttpStatusCode.NoContent, sopSignoff.StatusCode);

        // 4. Phase 3 Live KPI Dashboard returns real PostgreSQL metrics (not null)
        var kpi = await managerClient.GetFromJsonAsync<KpiDashboardResponseDto>(
            "/api/warehouse/kpi/dashboard?warehouseId=WH_001"
        );
        Assert.NotNull(kpi);
        Assert.True(kpi.DataSourceAvailable);
        Assert.Empty(kpi.MissingSources);
        Assert.NotNull(kpi.OverallScore);
        Assert.All(
            kpi.Metrics.Where(m =>
                m.Definition.Code
                    is "dead_stock"
                        or "warehouse_productivity"
                        or "inventory_turnover"
                        or "supplier_ontime"
            ),
            m => Assert.Null(m.CurrentValue)
        );

        // A seeded slug never authorizes unrelated callers.
        var chatSend = await managerClient.PostAsJsonAsync(
            "/api/warehouse/chat/sahiru-kapila/messages",
            new SendChatMessageInput { Body = "Please prioritize Bin G01 check." }
        );
        Assert.Equal(HttpStatusCode.NotFound, chatSend.StatusCode);

        var staffWs = await staffClient.GetFromJsonAsync<WarehouseFullWorkspaceDto>("/api/warehouse/workspace");
        Assert.NotNull(staffWs);
        Assert.Equal(beforeRice - 40, staffWs.Overview.Inventory.Single(i => i.Sku == "SKU-R25").StockQty);
        Assert.Equal("Picked", staffWs.PickingTasks.Single(p => p.Id == rice.Id).Status);
        Assert.Equal("Completed", staffWs.RelocationTasks.Single(r => r.Id == "REL-201").Status);
        Assert.Equal("Resolved", staffWs.Exceptions.Single(e => e.Id == createdExc.Id).StaffStatus);
        Assert.Equal("Verified correction", staffWs.SopFindings.Single(f => f.Id == "SOP-F-02").StaffStatus);
        Assert.Empty(staffWs.Conversations);
        Assert.Empty(mgrWs.Conversations);

        // 6. Profile, Preferences & Password Change persistence
        var profileResp = await staffClient.PutAsJsonAsync(
            "/api/warehouse/profile",
            new UpdateUserProfileInput
            {
                FirstName = "Kapila",
                LastName = "Gamage",
                DisplayName = "Kapila G.",
                Phone = "0771234567",
                Address = "No 10, Warehouse Rd",
                City = "Colombo",
                Province = "Western province",
            }
        );
        Assert.Equal(HttpStatusCode.OK, profileResp.StatusCode);

        var prefResp = await staffClient.PutAsJsonAsync(
            "/api/warehouse/preferences",
            new UpdateWarehousePreferencesInput { ThemePreference = "dark", NotificationsEnabled = false }
        );
        Assert.Equal(HttpStatusCode.OK, prefResp.StatusCode);
        var updatedProfile = await prefResp.Content.ReadFromJsonAsync<UserProfileDto>();
        Assert.NotNull(updatedProfile);
        Assert.Equal("Kapila G.", updatedProfile.DisplayName);
        Assert.Equal("dark", updatedProfile.ThemePreference);
        Assert.False(updatedProfile.NotificationsEnabled);

        var nextPassword = factory.Password + "9!";
        var pwResp = await staffClient.PostAsJsonAsync(
            "/api/auth/change-password",
            new { currentPassword = factory.Password, newPassword = nextPassword }
        );
        Assert.Equal(HttpStatusCode.NoContent, pwResp.StatusCode);

        var relogin = await staffClient.PostAsJsonAsync(
            "/api/auth/login",
            new { username = staffUser.UserName, password = nextPassword }
        );
        Assert.Equal(HttpStatusCode.OK, relogin.StatusCode);
    }

    [Fact]
    public async Task Reports_SopAck_KpiRevision_InboundReceive_SessionRestore_And_BranchSync_WorkEndToEnd()
    {
        using var factory = new AuthenticationFactory();
        using (var scope = factory.Services.CreateScope())
        {
            var workspace = scope.ServiceProvider.GetRequiredService<WarehouseWorkspaceService>();
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            await workspace.EnsureBaselineSeededAsync(CancellationToken.None);
            await WarehouseWorkflowTestData.EnsureSeededAsync(db, CancellationToken.None);
            // The fictional baseline has insufficient milk and fixed expiry dates.
            foreach (var item in db.WarehouseStockItems)
            {
                item.ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddMonths(1));
                if (item.Sku == "SKU-M01")
                    item.StockQty = 60;
            }
            await db.SaveChangesAsync();
        }

        var managerUser = await factory.CreateUserAsync("WarehouseManager");
        var staffUser = await factory.CreateUserAsync("WarehouseStaff");
        await factory.MutateAsync(
            async (db, _) =>
            {
                db.WarehouseRelocationTasks.Single(r => r.TaskCode == "REL-201").AssignedStaff =
                    "@" + staffUser.UserName;
                db.WarehouseSopFindings.Single(f => f.FindingCode == "SOP-F-02").AssignedStaff =
                    "@" + staffUser.UserName;
                await db.SaveChangesAsync();
            }
        );

        // 1. Warehouse session restore cookie & revocation
        using var mgrLoginClient = factory.NewClient();
        var mgrLogin = await mgrLoginClient.PostAsJsonAsync(
            "/api/auth/login",
            new { username = managerUser.UserName, password = factory.Password }
        );
        mgrLogin.EnsureSuccessStatusCode();
        var mgrCookie = mgrLogin
            .Headers.GetValues("Set-Cookie")
            .Single(x => x.StartsWith("aurevix-warehouse-session="));
        using var restoreClient = factory.NewClient();
        restoreClient.DefaultRequestHeaders.Add("Cookie", mgrCookie.Split(';')[0]);
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await restoreClient.PostAsync("/api/auth/warehouse-session", null)).StatusCode
        );
        restoreClient.DefaultRequestHeaders.Add("X-Aurevix-Restore", "1");
        var restored = await restoreClient.PostAsync("/api/auth/warehouse-session", null);
        restored.EnsureSuccessStatusCode();

        using var managerClient = factory.NewClient();
        await AuthenticateAsync(factory, managerClient, managerUser);
        using var staffClient = factory.NewClient();
        await AuthenticateAsync(factory, staffClient, staffUser);

        // 2. Reports endpoint returns live PostgreSQL data
        var reportResp = await managerClient.GetAsync(
            "/api/warehouse/reports?period=Last%207%20days&category=All%20categories"
        );
        reportResp.EnsureSuccessStatusCode();
        var report = await reportResp.Content.ReadFromJsonAsync<WarehouseReportsDto>();
        Assert.NotNull(report);
        Assert.True(report.TotalStockUnits > 0);
        Assert.Equal(7, report.MovementSeries.Count);

        // 3. Staff SOP acknowledge persists
        var ackResp = await staffClient.PostAsync("/api/warehouse/sop/findings/SOP-F-02/acknowledge", null);
        ackResp.EnsureSuccessStatusCode();

        // 4. KPI Revision request persists
        var kpiReqResp = await managerClient.PostAsJsonAsync(
            "/api/warehouse/kpi/revision-requests",
            new CreateKpiRevisionRequestInput
            {
                KpiCode = "inventory_accuracy",
                KpiName = "Inventory Accuracy",
                CurrentTarget = 99.0m,
                RequestedTarget = 99.5m,
                Reason = "Adjusted after Q4 cycle count baseline.",
            }
        );
        kpiReqResp.EnsureSuccessStatusCode();

        // 5. Replenishment & Inbound Receive updates stock in PostgreSQL
        var rplResp = await managerClient.PostAsJsonAsync(
            "/api/warehouse/replenishment-requests",
            new { Items = "Keeri Samba Rice 5kg", Quantities = "50 units" }
        );
        rplResp.EnsureSuccessStatusCode();
        var rpl = await rplResp.Content.ReadFromJsonAsync<ReplenishmentRequestDto>();
        Assert.NotNull(rpl);
        Assert.Empty(rpl.To);

        var rcvResp = await managerClient.PostAsJsonAsync(
            "/api/warehouse/inbound-orders/receive",
            new ReceiveInboundGoodsInput
            {
                LinkedReference = rpl.Id,
                SupplierName = "Araliya Mills",
                Lines =
                [
                    new ReceiveInboundLineInput
                    {
                        Sku = "SKU-R25",
                        ProductName = "Keeri Samba Rice 5kg",
                        OrderedQty = 50,
                        ReceivedQty = 50,
                    },
                ],
            }
        );
        rcvResp.EnsureSuccessStatusCode();

        // 6. Two-way Branch <-> Warehouse sync
        var groupId = Guid.NewGuid();
        var branchId = Guid.NewGuid();
        var skuId = Guid.NewGuid();
        await factory.MutateAsync(
            async (db, _) =>
            {
                var cat = new Category
                {
                    Id = Guid.NewGuid(),
                    Name = "Dairy",
                    NormalizedName = "DAIRY",
                    Code = "CAT-DRY",
                    NormalizedCode = "CAT-DRY",
                };
                var unit = new Unit
                {
                    Id = Guid.NewGuid(),
                    Name = "Pack",
                    NormalizedName = "PACK",
                    Code = "U-PK",
                    NormalizedCode = "U-PK",
                };
                var product = new Product
                {
                    Id = Guid.NewGuid(),
                    Name = "Rich Life Fresh Milk 1L",
                    CategoryId = cat.Id,
                    BaseUnitId = unit.Id,
                };
                var branch = new Location
                {
                    Id = branchId,
                    Code = "BR_099",
                    NormalizedCode = "BR_099",
                    Name = "Gampaha Branch",
                    NormalizedName = "GAMPAHA BRANCH",
                    Type = "Branch",
                    Status = "Active",
                };
                var warehouse = new Location
                {
                    Id = Guid.NewGuid(),
                    Code = "WH_001",
                    NormalizedCode = "WH_001",
                    Name = "Central Warehouse",
                    NormalizedName = "CENTRAL WAREHOUSE",
                    Type = "Warehouse",
                    Status = "Active",
                };
                var sku = new ProductSku
                {
                    Id = skuId,
                    ProductId = product.Id,
                    Sku = "SKU-M01",
                    NormalizedSku = "SKU-M01",
                };
                db.Categories.Add(cat);
                db.Units.Add(unit);
                db.Products.Add(product);
                db.Locations.AddRange(branch, warehouse);
                db.ProductSkus.Add(sku);
                db.BranchEntries.Add(
                    new BranchEntry
                    {
                        Id = Guid.NewGuid(),
                        LocationId = branchId,
                        DestinationId = warehouse.Id,
                        ActorId = staffUser.Id,
                        ProductSkuId = skuId,
                        Kind = "Warehouse request",
                        Status = "Pending",
                        Note = "Restock chilled milk",
                        Quantity = 12,
                        RequestGroupId = groupId,
                        Priority = "High",
                        CreatedUtc = DateTime.UtcNow,
                    }
                );
                await db.SaveChangesAsync();
            }
        );

        var ws = await (
            await managerClient.GetAsync("/api/warehouse/workspace")
        ).Content.ReadFromJsonAsync<WarehouseFullWorkspaceDto>();
        Assert.NotNull(ws);
        Assert.Equal("Assigned", ws.SopFindings.Single(f => f.Id == "SOP-F-02").StaffStatus);
        Assert.Contains(ws.KpiRevisionRequests!, k => k.KpiCode == "inventory_accuracy");
        Assert.Contains(ws.GoodsReceipts!, g => g.Linked == rpl.Id);
        var syncedReq = Assert.Single(ws.Requests, r => r.BranchCode == "BR_099");

        (
            await managerClient.PostAsync($"/api/warehouse/requests/{syncedReq.Id}/approve", null)
        ).EnsureSuccessStatusCode();
        var afterApprove = await (
            await managerClient.GetAsync("/api/warehouse/workspace")
        ).Content.ReadFromJsonAsync<WarehouseFullWorkspaceDto>();
        var pkl = Assert.Single(afterApprove!.PickingTasks, p => p.RequestId == syncedReq.Id);
        var task = $"/api/warehouse/picking-tasks/{pkl.Id}";
        Assert.Equal(HttpStatusCode.BadRequest, (await managerClient.PostAsync($"{task}/complete", null)).StatusCode);
        (await managerClient.PostAsync($"{task}/start", null)).EnsureSuccessStatusCode();
        (
            await managerClient.PostAsJsonAsync($"{task}/confirm-qty", new { pickedQty = pkl.ApprovedQty })
        ).EnsureSuccessStatusCode();
        foreach (var stage in new[] { "verify", "start-packing", "complete-packing", "ready-dispatch", "complete" })
            (await managerClient.PostAsync($"{task}/{stage}", null)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.BadRequest, (await managerClient.PostAsync($"{task}/complete", null)).StatusCode);

        using var verifyScope = factory.Services.CreateScope();
        var verifyDb = verifyScope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var branchEntry = verifyDb.BranchEntries.Single(e => e.RequestGroupId == groupId);
        var branchStock = verifyDb.BranchStocks.Single(s => s.LocationId == branchId && s.ProductSkuId == skuId);
        Assert.Equal("Dispatched", branchEntry.Status);
        Assert.Equal(12, branchStock.Quantity);

        // 7. Supply adjustments, SOP follow-up, and Staff SOP checklist toggle
        var supResp = await managerClient.PostAsJsonAsync(
            "/api/warehouse/supply-adjustments",
            new CreateSupplyAdjustmentInput
            {
                Product = "White Sugar 1kg · SKU-SUG",
                CurrentQty = "200 units",
                RequestedQty = "320 units",
                DeliveryFrequency = "Weekly",
                EffectiveDate = "15 Dec 2026",
                Reason = "Holiday demand buffer",
            }
        );
        supResp.EnsureSuccessStatusCode();

        (await managerClient.PostAsync("/api/warehouse/sop/follow-up", null)).EnsureSuccessStatusCode();
        var toggleResp = await staffClient.PostAsync("/api/warehouse/sop/checklist/SOP-01/toggle", null);
        toggleResp.EnsureSuccessStatusCode();

        var afterChecklist = await (
            await staffClient.GetAsync("/api/warehouse/workspace")
        ).Content.ReadFromJsonAsync<WarehouseFullWorkspaceDto>();
        Assert.NotNull(afterChecklist);
        Assert.Empty(afterChecklist.SupplyAdjustments!);
        var managerAfter = await managerClient.GetFromJsonAsync<WarehouseFullWorkspaceDto>("/api/warehouse/workspace");
        Assert.Contains(managerAfter!.SupplyAdjustments!, s => s.Requested == "320 units");
        Assert.False(afterChecklist.SopChecklist!.Single(c => c.Code == "SOP-01").IsChecked);
    }

    private static async Task AuthenticateAsync(
        AuthenticationFactory factory,
        HttpClient client,
        Aurevix.Api.Auth.ApplicationUser user
    )
    {
        var login = await client.PostAsJsonAsync(
            "/api/auth/login",
            new { username = user.UserName, password = factory.Password }
        );
        login.EnsureSuccessStatusCode();
        var body = await login.Content.ReadFromJsonAsync<LoginReply>();
        Assert.NotNull(body);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", body.AccessToken);
    }

    private sealed record LoginReply(string AccessToken);
}
