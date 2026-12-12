using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Aurevix.Api.Data;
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
            await WarehouseWorkflowSeeder.EnsureSeededAsync(db, CancellationToken.None);
        }

        var managerUser = await factory.CreateUserAsync("WarehouseManager");
        var staffUser = await factory.CreateUserAsync("WarehouseStaff");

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

        // Staff confirms picked qty on PKL-1048-01 & relocation REL-201
        var pickResp = await staffClient.PostAsJsonAsync("/api/warehouse/picking-tasks/PKL-1048-01/confirm-qty",
            new ConfirmPickedQtyInput { PickedQty = 40 });
        Assert.Equal(HttpStatusCode.NoContent, pickResp.StatusCode);

        var relocResp = await staffClient.PostAsync("/api/warehouse/relocations/REL-201/confirm", null);
        Assert.Equal(HttpStatusCode.NoContent, relocResp.StatusCode);

        // 3. Phase 3: Staff creates exception, Manager resolves; Staff submits SOP evidence, Manager signs off
        var excCreate = await staffClient.PostAsJsonAsync("/api/warehouse/exceptions", new CreateWarehouseExceptionInput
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
        });
        Assert.Equal(HttpStatusCode.Created, excCreate.StatusCode);
        var createdExc = await excCreate.Content.ReadFromJsonAsync<ExceptionRecordDto>();
        Assert.NotNull(createdExc);

        var excResolve = await managerClient.PostAsJsonAsync($"/api/warehouse/exceptions/{createdExc.Id}/resolve",
            new ExceptionTextInput { Text = "Repacked and cleared." });
        Assert.Equal(HttpStatusCode.NoContent, excResolve.StatusCode);

        var sopEvidence = await staffClient.PostAsJsonAsync("/api/warehouse/sop/findings/SOP-F-02/evidence",
            new SubmitSopEvidenceInput { EvidenceNote = "Drip tray cleaned and sanitized." });
        Assert.Equal(HttpStatusCode.NoContent, sopEvidence.StatusCode);

        var sopSignoff = await managerClient.PostAsync("/api/warehouse/sop/findings/SOP-F-02/sign-off", null);
        Assert.Equal(HttpStatusCode.NoContent, sopSignoff.StatusCode);

        // 4. Phase 3 Live KPI Dashboard returns real PostgreSQL metrics (not null)
        var kpi = await managerClient.GetFromJsonAsync<KpiDashboardResponseDto>("/api/warehouse/kpi/dashboard?warehouseId=WH_001");
        Assert.NotNull(kpi);
        Assert.True(kpi.DataSourceAvailable);
        Assert.Empty(kpi.MissingSources);
        Assert.NotNull(kpi.OverallScore);

        // 5. Phase 4: Manager sends chat message -> Staff sees it in workspace
        var chatSend = await managerClient.PostAsJsonAsync("/api/warehouse/chat/sahiru-kapila/messages",
            new SendChatMessageInput { Body = "Please prioritize Bin G01 check." });
        Assert.Equal(HttpStatusCode.NoContent, chatSend.StatusCode);

        var staffWs = await staffClient.GetFromJsonAsync<WarehouseFullWorkspaceDto>("/api/warehouse/workspace");
        Assert.NotNull(staffWs);
        Assert.Equal(beforeRice - 40, staffWs.Overview.Inventory.Single(i => i.Sku == "SKU-R25").StockQty);
        Assert.Equal("Picked", staffWs.PickingTasks.Single(p => p.Id == "PKL-1048-01").Status);
        Assert.Equal("Completed", staffWs.RelocationTasks.Single(r => r.Id == "REL-201").Status);
        Assert.Equal("Resolved", staffWs.Exceptions.Single(e => e.Id == createdExc.Id).StaffStatus);
        Assert.Equal("Verified correction", staffWs.SopFindings.Single(f => f.Id == "SOP-F-02").StaffStatus);
        Assert.Contains(staffWs.Conversations.Single(c => c.Id == "sahiru-kapila").Messages,
            m => m.Body == "Please prioritize Bin G01 check.");

        // 6. Profile, Preferences & Password Change persistence
        var profileResp = await staffClient.PutAsJsonAsync("/api/warehouse/profile", new UpdateUserProfileInput
        {
            FirstName = "Kapila",
            LastName = "Gamage",
            DisplayName = "Kapila G.",
            Email = "kapila.updated@aurevix.com",
            Phone = "0771234567",
            Address = "No 10, Warehouse Rd",
            City = "Colombo",
            Province = "Western province",
        });
        Assert.Equal(HttpStatusCode.OK, profileResp.StatusCode);

        var prefResp = await staffClient.PutAsJsonAsync("/api/warehouse/preferences", new UpdateWarehousePreferencesInput
        {
            ThemePreference = "dark",
            NotificationsEnabled = false,
        });
        Assert.Equal(HttpStatusCode.OK, prefResp.StatusCode);
        var updatedProfile = await prefResp.Content.ReadFromJsonAsync<UserProfileDto>();
        Assert.NotNull(updatedProfile);
        Assert.Equal("Kapila G.", updatedProfile.DisplayName);
        Assert.Equal("dark", updatedProfile.ThemePreference);
        Assert.False(updatedProfile.NotificationsEnabled);

        var nextPassword = factory.Password + "9!";
        var pwResp = await staffClient.PostAsJsonAsync("/api/auth/change-password", new
        {
            currentPassword = factory.Password,
            newPassword = nextPassword,
        });
        Assert.Equal(HttpStatusCode.NoContent, pwResp.StatusCode);

        var relogin = await staffClient.PostAsJsonAsync("/api/auth/login", new
        {
            username = staffUser.UserName,
            password = nextPassword,
        });
        Assert.Equal(HttpStatusCode.OK, relogin.StatusCode);
    }

    private static async Task AuthenticateAsync(
        AuthenticationFactory factory,
        HttpClient client,
        Aurevix.Api.Auth.ApplicationUser user)
    {
        var login = await client.PostAsJsonAsync("/api/auth/login", new
        {
            username = user.UserName,
            password = factory.Password,
        });
        login.EnsureSuccessStatusCode();
        var body = await login.Content.ReadFromJsonAsync<LoginReply>();
        Assert.NotNull(body);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", body.AccessToken);
    }

    private sealed record LoginReply(string AccessToken);
}
