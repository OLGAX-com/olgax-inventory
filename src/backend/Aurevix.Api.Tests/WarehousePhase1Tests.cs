using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Aurevix.Api.Modules.Warehouse;
using Aurevix.Api.Modules.Warehouse.Contracts;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class WarehousePhase1Tests
{
    [Fact]
    public async Task WarehouseManagerAndStaffSharePersistedInventoryAndShelfLocations()
    {
        using var factory = new AuthenticationFactory();
        using (var scope = factory.Services.CreateScope())
        {
            var warehouse = scope.ServiceProvider.GetRequiredService<WarehouseWorkspaceService>();
            await warehouse.EnsureBaselineSeededAsync(CancellationToken.None);
        }

        var managerUser = await factory.CreateUserAsync("WarehouseManager");
        var staffUser = await factory.CreateUserAsync("WarehouseStaff");
        var purchasingUser = await factory.CreateUserAsync("PurchasingManager");

        using var managerClient = factory.NewClient();
        using var staffClient = factory.NewClient();
        using var purchasingClient = factory.NewClient();

        await AuthenticateAsync(factory, managerClient, managerUser);
        await AuthenticateAsync(factory, staffClient, staffUser);
        await AuthenticateAsync(factory, purchasingClient, purchasingUser);

        // Non-warehouse roles must be rejected
        var forbiddenResp = await purchasingClient.GetAsync("/api/warehouse/overview");
        Assert.Equal(HttpStatusCode.Forbidden, forbiddenResp.StatusCode);

        // Staff cannot create manager-only shelf locations
        var staffCreateShelf = await staffClient.PostAsJsonAsync(
            "/api/warehouse/locations",
            new CreateShelfLocationRequest
            {
                LocationCode = "C-R09-S01",
                ZoneCode = "ZONE-C",
                Rack = "09",
                Shelf = "01",
                AssignedStaff = "Kapila Gamage",
            }
        );
        Assert.Equal(HttpStatusCode.Forbidden, staffCreateShelf.StatusCode);

        // Manager creates a new shelf location
        var managerCreateShelf = await managerClient.PostAsJsonAsync(
            "/api/warehouse/locations",
            new CreateShelfLocationRequest
            {
                LocationCode = "C-R09-S01",
                ZoneCode = "ZONE-C",
                Rack = "09",
                Shelf = "01",
                Bin = "Bin C91",
                AssignedStaff = "Kapila Gamage",
            }
        );
        Assert.Equal(HttpStatusCode.Created, managerCreateShelf.StatusCode);
        var createdShelf = await managerCreateShelf.Content.ReadFromJsonAsync<WarehouseShelfLocationDto>();
        Assert.NotNull(createdShelf);
        Assert.Equal("C-R09-S01", createdShelf.LocationCode);
        Assert.Equal("Available", createdShelf.Status);

        // Duplicate shelf location returns 409 Conflict
        var duplicateShelf = await managerClient.PostAsJsonAsync(
            "/api/warehouse/locations",
            new CreateShelfLocationRequest
            {
                LocationCode = "C-R09-S01",
                ZoneCode = "ZONE-C",
                Rack = "09",
                Shelf = "01",
                AssignedStaff = "Kapila Gamage",
            }
        );
        Assert.Equal(HttpStatusCode.Conflict, duplicateShelf.StatusCode);

        // Staff updates SKU-BCT stock (from 0 -> 15 and moves to Bin C91)
        var staffUpdate = await staffClient.PatchAsJsonAsync(
            "/api/warehouse/inventory/SKU-BCT/stock",
            new UpdateWarehouseStockRequest
            {
                StockQty = 15,
                Bin = "Bin C91",
                Reason = "Inbound receipt scan",
            }
        );
        Assert.Equal(HttpStatusCode.OK, staffUpdate.StatusCode);
        var updatedItem = await staffUpdate.Content.ReadFromJsonAsync<WarehouseStockItemDto>();
        Assert.NotNull(updatedItem);
        Assert.Equal(15, updatedItem.StockQty);
        Assert.Equal("Low Stock", updatedItem.ManagerStatus);
        Assert.Equal("Stored", updatedItem.StaffStorageStatus);
        Assert.Equal("Bin C91", updatedItem.Bin);

        // Manager overview immediately reflects Staff's update and shelf occupancy
        var managerOverview = await managerClient.GetFromJsonAsync<WarehouseOverviewDto>("/api/warehouse/overview");
        Assert.NotNull(managerOverview);
        var managerBct = managerOverview.Inventory.Single(i => i.Sku == "SKU-BCT");
        Assert.Equal(15, managerBct.StockQty);
        Assert.Equal("Low Stock", managerBct.ManagerStatus);
        var managerShelf = managerOverview.ShelfLocations.Single(s => s.LocationCode == "C-R09-S01");
        Assert.Equal("Occupied", managerShelf.Status);
        Assert.Contains(managerOverview.RecentLogs, l =>
            l.Reference == "SKU-BCT" && l.Detail.Contains("Inbound receipt scan")
        );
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
