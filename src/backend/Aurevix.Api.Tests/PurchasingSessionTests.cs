using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Aurevix.Api.Auth;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class PurchasingSessionTests
{
    private const string RestorePath = "/api/auth/purchasing-session";
    private const string CookieName = "aurevix-purchasing-session";

    [Fact]
    public async Task Purchasing_login_sets_a_protected_restore_cookie()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var buyer = await factory.CreateUserAsync("PurchasingManager");

        using var response = await client.PostAsJsonAsync(
            "/api/auth/login",
            new { username = buyer.UserName, password = factory.Password }
        );

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var cookie = Assert.Single(response.Headers.GetValues("Set-Cookie"), value =>
            value.StartsWith(CookieName + "=", StringComparison.Ordinal)
        );
        Assert.Contains("; path=" + RestorePath, cookie, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("; secure", cookie, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("; httponly", cookie, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("; samesite=strict", cookie, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Purchasing_session_is_restored_from_the_cookie()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var buyer = await factory.CreateUserAsync("PurchasingManager");
        var login = await factory.LoginAsync(client, buyer);

        using var response = await RestoreAsync(client);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var restored = (await response.Content.ReadFromJsonAsync<LoginResponse>())!;
        Assert.Equal(login.AccessToken, restored.AccessToken);
        Assert.Equal(buyer.Id, restored.User.Id);
        Assert.Equal("PurchasingManager", Assert.Single(restored.User.Roles));
    }

    [Fact]
    public async Task Restore_without_the_restore_header_is_rejected()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        await factory.LoginAsync(client, await factory.CreateUserAsync("PurchasingManager"));

        using var response = await client.PostAsync(RestorePath, null);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Expired_session_cannot_be_restored()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        await factory.LoginAsync(client, await factory.CreateUserAsync("PurchasingManager"));
        await factory.MutateAsync(
            async (database, _) =>
            {
                (await database.AuthenticationSessions.SingleAsync()).ExpiresAtUtc = DateTimeOffset.UtcNow.AddMinutes(
                    -1
                );
                await database.SaveChangesAsync();
            }
        );

        using var response = await RestoreAsync(client);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Revoked_session_cannot_be_restored()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        await factory.LoginAsync(client, await factory.CreateUserAsync("PurchasingManager"));
        await factory.MutateAsync(
            async (database, _) =>
            {
                (await database.AuthenticationSessions.SingleAsync()).RevokedAtUtc = DateTimeOffset.UtcNow;
                await database.SaveChangesAsync();
            }
        );

        using var response = await RestoreAsync(client);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Logout_deletes_the_cookie_and_a_copied_cookie_cannot_be_replayed()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var login = await factory.LoginAsync(client, await factory.CreateUserAsync("PurchasingManager"));

        using var logout = new HttpRequestMessage(HttpMethod.Post, "/api/auth/logout");
        logout.Headers.Authorization = new AuthenticationHeaderValue("Bearer", login.AccessToken);
        using var logoutResponse = await client.SendAsync(logout);

        Assert.Equal(HttpStatusCode.NoContent, logoutResponse.StatusCode);
        Assert.Contains(logoutResponse.Headers.GetValues("Set-Cookie"), value =>
            value.StartsWith(CookieName + "=;", StringComparison.Ordinal)
        );
        using var afterLogout = await RestoreAsync(client);
        Assert.Equal(HttpStatusCode.Unauthorized, afterLogout.StatusCode);
        using var attacker = factory.NewClient();
        using var replay = await RestoreAsync(attacker, RestorePath, $"{CookieName}={login.AccessToken}");
        Assert.Equal(HttpStatusCode.Unauthorized, replay.StatusCode);
    }

    [Fact]
    public async Task Password_change_deletes_the_restore_cookie()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var login = await factory.LoginAsync(client, await factory.CreateUserAsync("PurchasingManager"));

        using var change = new HttpRequestMessage(HttpMethod.Post, "/api/auth/change-password")
        {
            Content = JsonContent.Create(
                new { currentPassword = factory.Password, newPassword = factory.Password + "Z1!" }
            ),
        };
        change.Headers.Authorization = new AuthenticationHeaderValue("Bearer", login.AccessToken);
        using var response = await client.SendAsync(change);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Contains(response.Headers.GetValues("Set-Cookie"), value =>
            value.StartsWith(CookieName + "=;", StringComparison.Ordinal)
        );
    }

    [Theory]
    [InlineData("Admin")]
    [InlineData("BranchManager")]
    [InlineData("WarehouseManager")]
    [InlineData("Supplier")]
    public async Task Another_role_cannot_use_the_purchasing_restore_endpoint(string role)
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var login = await factory.LoginAsync(client, await factory.CreateUserAsync(role));

        using var otherClient = factory.NewClient();
        using var response = await RestoreAsync(otherClient, RestorePath, $"{CookieName}={login.AccessToken}");

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Theory]
    [InlineData("Admin", "admin")]
    [InlineData("BranchManager", "branch")]
    [InlineData("BranchStaff", "branch")]
    [InlineData("WarehouseManager", "warehouse")]
    [InlineData("WarehouseStaff", "warehouse")]
    [InlineData("Supplier", "supplier")]
    public async Task Existing_roles_keep_their_own_restore_cookie(string role, string area)
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var user = await factory.CreateUserAsync(role);
        using var login = await client.PostAsJsonAsync(
            "/api/auth/login",
            new { username = user.UserName, password = factory.Password }
        );

        Assert.DoesNotContain(login.Headers.GetValues("Set-Cookie"), value =>
            value.StartsWith(CookieName + "=", StringComparison.Ordinal)
            && !value.StartsWith(CookieName + "=;", StringComparison.Ordinal)
        );
        using var response = await RestoreAsync(client, $"/api/auth/{area}-session");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    private static async Task<HttpResponseMessage> RestoreAsync(
        HttpClient client,
        string path = RestorePath,
        string? cookie = null
    )
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, path);
        request.Headers.Add("X-Aurevix-Restore", "1");
        if (cookie is not null)
            request.Headers.TryAddWithoutValidation("Cookie", cookie);
        return await client.SendAsync(request);
    }
}
