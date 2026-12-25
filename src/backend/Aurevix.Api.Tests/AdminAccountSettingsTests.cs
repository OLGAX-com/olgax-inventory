using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class AdminAccountSettingsTests
{
    private static void Authenticate(HttpClient client, string token) =>
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);

    [Fact]
    public async Task Profile_is_current_admin_only_and_updates_whitelisted_fields()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var admin = await factory.CreateUserAsync();
        var other = await factory.CreateUserAsync("Supplier");
        var login = await factory.LoginAsync(client, admin);
        Authenticate(client, login.AccessToken);

        var get = await client.GetAsync("/api/admin/account-settings");
        Assert.Equal(HttpStatusCode.OK, get.StatusCode);
        Assert.True(get.Headers.CacheControl?.NoStore);
        var body = await get.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(admin.UserName, body.GetProperty("username").GetString());
        Assert.False(body.TryGetProperty("passwordHash", out _));
        Assert.False(body.TryGetProperty("securityStamp", out _));

        var update = await client.PutAsJsonAsync(
            "/api/admin/account-settings/profile",
            new { fullName = "  Admin User  ", phoneNumber = "+94 77 123 4567" }
        );
        Assert.Equal(HttpStatusCode.NoContent, update.StatusCode);
        using (var database = new ApplicationDbContext(factory.DatabaseOptions))
        {
            var saved = await database.Users.SingleAsync(user => user.Id == admin.Id);
            Assert.Equal("Admin User", saved.FullName);
            Assert.Equal("+94 77 123 4567", saved.PhoneNumber);
            Assert.Null(saved.Email);
            Assert.NotEqual(other.Id, saved.Id);
        }

        var injected = await client.PutAsJsonAsync(
            "/api/admin/account-settings/profile",
            new
            {
                fullName = "Admin",
                phoneNumber = "",
                userId = other.Id,
                email = "attacker@example.test",
            }
        );
        Assert.Equal(HttpStatusCode.BadRequest, injected.StatusCode);
        using var reload = await client.GetAsync("/api/admin/account-settings");
        var after = await reload.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("Admin User", after.GetProperty("fullName").GetString());
    }

    [Fact]
    public async Task Profile_requires_current_admin_and_rejects_invalid_phone()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/admin/account-settings")).StatusCode);
        var supplier = await factory.CreateUserAsync("Supplier");
        var login = await factory.LoginAsync(client, supplier);
        Authenticate(client, login.AccessToken);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/admin/account-settings")).StatusCode);
        var invalid = await client.PutAsJsonAsync(
            "/api/admin/account-settings/profile",
            new { fullName = "Name", phoneNumber = "not a number" }
        );
        Assert.Equal(HttpStatusCode.Forbidden, invalid.StatusCode);
    }

    [Fact]
    public async Task Password_change_uses_identity_and_revokes_every_existing_session()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var supplier = await factory.CreateUserAsync("Supplier");
        var first = await factory.LoginAsync(client, supplier);
        var second = await factory.LoginAsync(client, supplier);
        Authenticate(client, first.AccessToken);

        var wrong = await client.PostAsJsonAsync(
            "/api/auth/change-password",
            new { currentPassword = "wrong-input", newPassword = "Bb8!" + Guid.NewGuid().ToString("N") }
        );
        Assert.Equal(HttpStatusCode.BadRequest, wrong.StatusCode);
        var weak = await client.PostAsJsonAsync(
            "/api/auth/change-password",
            new { currentPassword = factory.Password, newPassword = "weak" }
        );
        Assert.Equal(HttpStatusCode.BadRequest, weak.StatusCode);
        var same = await client.PostAsJsonAsync(
            "/api/auth/change-password",
            new { currentPassword = factory.Password, newPassword = factory.Password }
        );
        Assert.Equal(HttpStatusCode.BadRequest, same.StatusCode);
        Assert.Equal(
            VerificationCodeService.PasswordPolicy,
            (await same.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("message").GetString()
        );
        using (var database = new ApplicationDbContext(factory.DatabaseOptions))
            Assert.All(await database.AuthenticationSessions.ToListAsync(), session =>
                Assert.Null(session.RevokedAtUtc)
            );

        var newPassword = "Cc7!" + Guid.NewGuid().ToString("N");
        var changed = await client.PostAsJsonAsync(
            "/api/auth/change-password",
            new { currentPassword = factory.Password, newPassword }
        );
        Assert.Equal(HttpStatusCode.NoContent, changed.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/auth/me")).StatusCode);

        Authenticate(client, second.AccessToken);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/auth/me")).StatusCode);

        using (var database = new ApplicationDbContext(factory.DatabaseOptions))
            Assert.All(await database.AuthenticationSessions.ToListAsync(), session =>
                Assert.NotNull(session.RevokedAtUtc)
            );
        using var fresh = factory.NewClient();
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (
                await fresh.PostAsJsonAsync(
                    "/api/auth/login",
                    new { username = supplier.UserName, password = factory.Password }
                )
            ).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.OK,
            (
                await fresh.PostAsJsonAsync(
                    "/api/auth/login",
                    new { username = supplier.UserName, password = newPassword }
                )
            ).StatusCode
        );
    }

    [Fact]
    public async Task Purchasing_manager_can_change_only_their_own_password_and_must_sign_in_again()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var purchasingManager = await factory.CreateUserAsync("PurchasingManager");
        var otherUser = await factory.CreateUserAsync("Supplier");
        var login = await factory.LoginAsync(client, purchasingManager);
        Authenticate(client, login.AccessToken);
        var originalPasswordHash = purchasingManager.PasswordHash;

        var crossUser = await client.PostAsJsonAsync(
            "/api/auth/change-password",
            new
            {
                currentPassword = factory.Password,
                newPassword = "NewAa1!" + Guid.NewGuid().ToString("N"),
                userId = otherUser.Id,
            }
        );
        Assert.Equal(HttpStatusCode.BadRequest, crossUser.StatusCode);

        var nextPassword = "NewAa1!" + Guid.NewGuid().ToString("N");
        Assert.Equal(
            HttpStatusCode.NoContent,
            (
                await client.PostAsJsonAsync(
                    "/api/auth/change-password",
                    new { currentPassword = factory.Password, newPassword = nextPassword }
                )
            ).StatusCode
        );
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/auth/me")).StatusCode);

        using var fresh = factory.NewClient();
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (
                await fresh.PostAsJsonAsync(
                    "/api/auth/login",
                    new { username = purchasingManager.UserName, password = factory.Password }
                )
            ).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.OK,
            (
                await fresh.PostAsJsonAsync(
                    "/api/auth/login",
                    new { username = purchasingManager.UserName, password = nextPassword }
                )
            ).StatusCode
        );
        using var database = new ApplicationDbContext(factory.DatabaseOptions);
        var updatedUser = await database.Users.SingleAsync(user => user.Id == purchasingManager.Id);
        Assert.NotEqual(originalPasswordHash, updatedUser.PasswordHash);
        Assert.True(await database.Users.AnyAsync(user => user.Id == otherUser.Id));
        using var otherAccount = factory.NewClient();
        Assert.Equal(
            HttpStatusCode.OK,
            (
                await otherAccount.PostAsJsonAsync(
                    "/api/auth/login",
                    new { username = otherUser.UserName, password = factory.Password }
                )
            ).StatusCode
        );
    }

    [Fact]
    public async Task Password_change_requires_authentication_and_is_rate_limited()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (
                await client.PostAsJsonAsync(
                    "/api/auth/change-password",
                    new { currentPassword = "x", newPassword = "y" }
                )
            ).StatusCode
        );
        var user = await factory.CreateUserAsync();
        var login = await factory.LoginAsync(client, user);
        Authenticate(client, login.AccessToken);
        HttpResponseMessage? last = null;
        for (var index = 0; index < 6; index++)
        {
            last?.Dispose();
            last = await client.PostAsJsonAsync(
                "/api/auth/change-password",
                new { currentPassword = "wrong-input", newPassword = "Bb8!" + Guid.NewGuid().ToString("N") }
            );
        }
        Assert.Equal((HttpStatusCode)429, last!.StatusCode);
        last.Dispose();
    }

    [PostgresFact]
    public async Task PostgreSQL_profile_update_is_current_admin_only_and_persists_with_the_migrated_limit()
    {
        using var factory = new AuthenticationFactory(postgres: true);
        using var client = factory.NewClient();
        var admin = await factory.CreateUserAsync();
        var supplier = await factory.CreateUserAsync("Supplier");
        Authenticate(client, (await factory.LoginAsync(client, admin)).AccessToken);

        var fullName = new string('A', 120);
        var update = await client.PutAsJsonAsync(
            "/api/admin/account-settings/profile",
            new { fullName, phoneNumber = "+94 77 123 4567" }
        );
        Assert.Equal(HttpStatusCode.NoContent, update.StatusCode);
        using (var database = new ApplicationDbContext(factory.DatabaseOptions))
        {
            var saved = await database.Users.SingleAsync(user => user.Id == admin.Id);
            Assert.Equal(fullName, saved.FullName);
            Assert.Equal("+94 77 123 4567", saved.PhoneNumber);
        }

        var tooLong = await client.PutAsJsonAsync(
            "/api/admin/account-settings/profile",
            new { fullName = fullName + "A", phoneNumber = "" }
        );
        Assert.Equal(HttpStatusCode.BadRequest, tooLong.StatusCode);
        Authenticate(client, (await factory.LoginAsync(client, supplier)).AccessToken);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/admin/account-settings")).StatusCode);
        Assert.Equal(
            HttpStatusCode.Forbidden,
            (
                await client.PutAsJsonAsync(
                    "/api/admin/account-settings/profile",
                    new { fullName = "Unauthorized", phoneNumber = "" }
                )
            ).StatusCode
        );

        factory.Dispose();
        Assert.Null(factory.CleanupFailure);
        Assert.False(factory.DisposableDatabaseExists());
    }

    [PostgresFact]
    public async Task PostgreSQL_password_change_revokes_sessions_and_rejects_old_jwts()
    {
        using var factory = new AuthenticationFactory(postgres: true);
        using var client = factory.NewClient();
        var supplier = await factory.CreateUserAsync("Supplier");
        var first = await factory.LoginAsync(client, supplier);
        var second = await factory.LoginAsync(client, supplier);
        Authenticate(client, first.AccessToken);

        var newPassword = "Dd8!" + Guid.NewGuid().ToString("N");
        var changed = await client.PostAsJsonAsync(
            "/api/auth/change-password",
            new { currentPassword = factory.Password, newPassword }
        );
        Assert.Equal(HttpStatusCode.NoContent, changed.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/auth/me")).StatusCode);
        Authenticate(client, second.AccessToken);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/auth/me")).StatusCode);

        using (var database = new ApplicationDbContext(factory.DatabaseOptions))
            Assert.All(await database.AuthenticationSessions.ToListAsync(), session =>
                Assert.NotNull(session.RevokedAtUtc)
            );
        using (var fresh = factory.NewClient())
        {
            Assert.Equal(
                HttpStatusCode.Unauthorized,
                (
                    await fresh.PostAsJsonAsync(
                        "/api/auth/login",
                        new { username = supplier.UserName, password = factory.Password }
                    )
                ).StatusCode
            );
            Assert.Equal(
                HttpStatusCode.OK,
                (
                    await fresh.PostAsJsonAsync(
                        "/api/auth/login",
                        new { username = supplier.UserName, password = newPassword }
                    )
                ).StatusCode
            );
        }

        factory.Dispose();
        Assert.Null(factory.CleanupFailure);
        Assert.False(factory.DisposableDatabaseExists());
    }
}
