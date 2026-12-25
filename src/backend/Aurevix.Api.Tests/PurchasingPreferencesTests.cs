using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Aurevix.Api.Modules.Purchasing.Preferences.Contracts;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class PurchasingPreferencesTests
{
    [Fact]
    public async Task PurchasingManagerCanReadAndPersistOnlyTheirPurchasingPreferences()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var user = await factory.CreateUserAsync("PurchasingManager");
        await AuthenticateAsync(factory, client, user);

        var defaults = (await client.GetFromJsonAsync<PurchasingPreferenceResponse>("/api/purchasing/preferences"))!;
        Assert.Equal("P01", defaults.DefaultScreen);
        Assert.Equal("comfortable", defaults.DisplayDensity);
        Assert.Equal(90, defaults.DefaultReportPeriodDays);
        Assert.Equal(0, defaults.Revision);
        Assert.Null(defaults.UpdatedAtUtc);

        var saved = await client.PutAsJsonAsync("/api/purchasing/preferences", new PurchasingPreferenceRequest
        {
            DefaultScreen = "P06",
            DisplayDensity = "compact",
            DefaultSearchText = "Supplier from buyer's records",
            DefaultReportPeriodDays = 180,
            NotifyOnSupplierResponses = true,
            NotifyOnDeliveryUpdates = true,
            NotifyOnInvoiceUpdates = false,
            Revision = defaults.Revision,
        });
        Assert.Equal(HttpStatusCode.OK, saved.StatusCode);
        var savedPreferences = (await saved.Content.ReadFromJsonAsync<PurchasingPreferenceResponse>())!;
        Assert.Equal(1, savedPreferences.Revision);
        Assert.Equal(DateTimeKind.Utc, savedPreferences.UpdatedAtUtc!.Value.UtcDateTime.Kind);

        var restored = (await client.GetFromJsonAsync<PurchasingPreferenceResponse>("/api/purchasing/preferences"))!;
        Assert.Equal("P06", restored.DefaultScreen);
        Assert.Equal("compact", restored.DisplayDensity);
        Assert.Equal("Supplier from buyer's records", restored.DefaultSearchText);
        Assert.Equal(180, restored.DefaultReportPeriodDays);
        Assert.True(restored.NotifyOnSupplierResponses);
        Assert.True(restored.NotifyOnDeliveryUpdates);
        Assert.False(restored.NotifyOnInvoiceUpdates);

        var stale = await client.PutAsJsonAsync("/api/purchasing/preferences", new PurchasingPreferenceRequest
        {
            DefaultScreen = "P01",
            DisplayDensity = "comfortable",
            DefaultReportPeriodDays = 90,
            Revision = 0,
        });
        Assert.Equal(HttpStatusCode.Conflict, stale.StatusCode);

        using var otherClient = factory.NewClient();
        var otherUser = await factory.CreateUserAsync("PurchasingManager");
        await AuthenticateAsync(factory, otherClient, otherUser);
        var otherDefaults = (await otherClient.GetFromJsonAsync<PurchasingPreferenceResponse>("/api/purchasing/preferences"))!;
        Assert.Equal("P01", otherDefaults.DefaultScreen);
        Assert.Equal(0, otherDefaults.Revision);
    }

    [Fact]
    public async Task PreferenceEndpointRejectsUnsupportedOptionsAndOtherRoles()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var user = await factory.CreateUserAsync("PurchasingManager");
        await AuthenticateAsync(factory, client, user);

        var invalid = await client.PutAsJsonAsync("/api/purchasing/preferences", new PurchasingPreferenceRequest
        {
            DefaultScreen = "P11",
            DisplayDensity = "ultra-compact",
            DefaultReportPeriodDays = 42,
        });
        Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);

        using var unauthorized = factory.NewClient();
        var warehouseUser = await factory.CreateUserAsync("WarehouseManager");
        await AuthenticateAsync(factory, unauthorized, warehouseUser);
        Assert.Equal(HttpStatusCode.Forbidden,
            (await unauthorized.GetAsync("/api/purchasing/preferences")).StatusCode);
    }

    private static async Task AuthenticateAsync(AuthenticationFactory factory, HttpClient client,
        Aurevix.Api.Auth.ApplicationUser user)
    {
        var login = await factory.LoginAsync(client, user);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", login.AccessToken);
    }
}
