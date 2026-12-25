using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Runtime.InteropServices;
using Aurevix.Api.Modules.Warehouse.Kpi;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Hosting.Server.Features;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class FrameworkUpgradeTests
{
    [Theory]
    [InlineData("Admin", true, true)]
    [InlineData("WarehouseManager", true, true)]
    [InlineData("WarehouseStaff", true, false)]
    [InlineData("PurchasingManager", false, false)]
    [InlineData("BranchManager", false, false)]
    [InlineData("BranchStaff", false, false)]
    [InlineData("Supplier", false, false)]
    public async Task Kestrel_preserves_warehouse_authorization_and_revocation(string role, bool canRead, bool canWrite)
    {
        // Real loopback HTTP, backed by the fixture's isolated in-memory Identity database.
        using var factory = new AuthenticationFactory();
        factory.UseKestrel(options => options.Listen(IPAddress.Loopback, 0));
        using var client = CreateLoopbackClient(factory);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/warehouse/kpi/dashboard")).StatusCode);
        var user = await factory.CreateUserAsync(role);
        var login = await factory.LoginAsync(client, user);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", login.AccessToken);

        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/auth/me")).StatusCode);
        Assert.Equal(
            canRead ? HttpStatusCode.OK : HttpStatusCode.Forbidden,
            (await client.GetAsync("/api/warehouse/kpi/dashboard")).StatusCode
        );
        Assert.Equal(
            canRead ? HttpStatusCode.OK : HttpStatusCode.Forbidden,
            (await client.GetAsync("/api/warehouse/kpi/targets")).StatusCode
        );
        Assert.Equal(
            role == "Admin" ? HttpStatusCode.NoContent : HttpStatusCode.Forbidden,
            (await client.GetAsync("/api/admin/access")).StatusCode
        );
        var request = new
        {
            Code = "TEST",
            Name = "Temporary KPI",
            Description = "Isolated HTTP check",
            Category = "Operations",
            Unit = "%",
            Direction = "higher_is_better",
            FormulaText = "test",
            TargetValue = 90,
            GoodThreshold = 90,
            WarningThreshold = 80,
            Weight = 5,
            WarehouseId = "WH_001",
        };
        Assert.Equal(
            canWrite ? HttpStatusCode.OK : HttpStatusCode.Forbidden,
            (await client.PostAsJsonAsync("/api/warehouse/kpi/targets", request)).StatusCode
        );
        var definitions = factory.Services.GetRequiredService<WarehouseKpiCalculationService>().GetDefinitions();
        Assert.Equal(
            canWrite ? HttpStatusCode.OK : HttpStatusCode.Forbidden,
            (
                await client.PatchAsJsonAsync(
                    $"/api/warehouse/kpi/targets/{definitions.First().Id}/status",
                    new { Active = false }
                )
            ).StatusCode
        );
        Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsync("/api/auth/logout", null)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/warehouse/kpi/dashboard")).StatusCode);
        Assert.StartsWith(".NET 10.", RuntimeInformation.FrameworkDescription);
    }

    [Fact]
    public async Task Development_openapi_document_is_generated_on_the_upgraded_runtime()
    {
        using var fixture = new AuthenticationFactory();
        using var factory = fixture.WithWebHostBuilder(builder => builder.UseEnvironment("Development"));
        factory.UseKestrel(options => options.Listen(IPAddress.Loopback, 0));
        using var client = CreateLoopbackClient(factory);
        using var reply = await client.GetAsync("/swagger/v1/swagger.json");
        Assert.Equal(HttpStatusCode.OK, reply.StatusCode);
        var document = await reply.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        Assert.True(document.GetProperty("paths").TryGetProperty("/api/auth/login", out _));
        Assert.True(document.GetProperty("paths").TryGetProperty("/api/admin/audit-events", out _));
        Assert.True(document.GetProperty("paths").TryGetProperty("/api/warehouse/kpi/dashboard", out _));
        var paths = document.GetProperty("paths");
        Assert.True(paths.GetProperty("/api/admin/dashboard").TryGetProperty("get", out _));
        Assert.True(paths.GetProperty("/api/supplier/workspace").TryGetProperty("get", out _));
        Assert.True(paths.GetProperty("/api/chat/contacts").TryGetProperty("get", out _));
        var conversations = paths.GetProperty("/api/chat/conversations");
        Assert.True(conversations.TryGetProperty("get", out _));
        Assert.True(conversations.TryGetProperty("post", out _));
        var messages = paths.GetProperty("/api/chat/conversations/{conversationId}/messages");
        Assert.True(messages.TryGetProperty("get", out _));
        Assert.True(messages.TryGetProperty("post", out _));
        Assert.True(paths.GetProperty("/api/chat/conversations/{conversationId}/read").TryGetProperty("post", out _));
    }

    private static HttpClient CreateLoopbackClient(WebApplicationFactory<Program> factory)
    {
        factory.StartServer();
        var addresses = factory.Services.GetRequiredService<IServer>().Features.Get<IServerAddressesFeature>()!;
        return new HttpClient(new HttpClientHandler { AllowAutoRedirect = false })
        {
            BaseAddress = new Uri(addresses.Addresses.Single()),
        };
    }
}
