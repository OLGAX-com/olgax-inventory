using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Admin.MasterData;
using Aurevix.Api.Modules.Branch;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class SharedSettingsTests
{
    private const string Settings = "/api/auth/me/settings";
    private const string Rename = "/api/branch/personal-details";

    [Theory]
    [InlineData("Admin", "admin")]
    [InlineData("BranchManager", "branch")]
    [InlineData("BranchStaff", "branch")]
    [InlineData("WarehouseManager", "warehouse")]
    [InlineData("WarehouseStaff", "warehouse")]
    [InlineData("Supplier", "supplier")]
    [InlineData("PurchasingManager", "purchasing")]
    public async Task SettingsAreScopedToTheAuthenticatedUserAcrossPasswordChangeAndLogin(string role, string portal)
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var user = await factory.CreateUserAsync(role);
        var other = await factory.CreateUserAsync(role);
        const string email = "Case.Sensitive@Example.test";
        await factory.MutateAsync(async (db, users) =>
        {
            var account = (await users.FindByIdAsync(user.Id))!;
            account.FullName = "Original Name";
            account.Email = email;
            Assert.True((await users.UpdateAsync(account)).Succeeded);
            if (portal == "branch")
            {
                var branch = new Location { Code = "B1", NormalizedCode = "B1", Name = "Test",
                    NormalizedName = "TEST", Type = "Branch", Status = "Active" };
                db.BranchMembers.Add(new BranchMember { UserId = user.Id, Location = branch, ProfileDetails = "{}" });
                await db.SaveChangesAsync();
            }
        });

        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(Settings)).StatusCode);
        var session = await factory.LoginAsync(client, user);
        var restore = "/api/auth/" + portal + "-session";
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsync(restore, null)).StatusCode);
        client.DefaultRequestHeaders.Add("X-Aurevix-Restore", "1");
        using var restored = await client.PostAsync(restore, null);
        restored.EnsureSuccessStatusCode();
        Assert.Equal(user.Id, (await restored.Content.ReadFromJsonAsync<LoginResponse>())!.User.Id);
        client.DefaultRequestHeaders.Remove("X-Aurevix-Restore");
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", session.AccessToken);
        using var reply = await client.GetAsync(Settings + "?userId=" + other.Id);
        reply.EnsureSuccessStatusCode();
        Assert.True(reply.Headers.CacheControl?.NoStore);
        var identity = await reply.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(5, identity.EnumerateObject().Count());
        Assert.Equal(user.Id, identity.GetProperty("id").GetString());
        var sessionInfo = await client.GetFromJsonAsync<JsonElement>("/api/auth/me");
        Assert.False(sessionInfo.TryGetProperty("email", out _));
        Assert.False(sessionInfo.TryGetProperty("fullName", out _));
        Assert.Equal(user.UserName, identity.GetProperty("username").GetString());
        Assert.Equal("Original Name", identity.GetProperty("fullName").GetString());
        Assert.Equal(email, identity.GetProperty("email").GetString());
        Assert.Equal(role, identity.GetProperty("roles")[0].GetString());
        Assert.Equal(HttpStatusCode.MethodNotAllowed, (await client.PutAsJsonAsync(Settings,
            new { userId = other.Id, fullName = "Not allowed" })).StatusCode);

        const string name = "Updated Name";
        switch (portal)
        {
            case "branch":
                Assert.Equal(HttpStatusCode.BadRequest, (await client.PatchAsJsonAsync(Rename,
                    new { userId = other.Id, displayName = name })).StatusCode);
                Assert.Equal(HttpStatusCode.BadRequest, (await client.PatchAsJsonAsync(Rename,
                    new { displayName = "   " })).StatusCode);
                (await client.PatchAsJsonAsync(Rename, new { displayName = "  " + name + " " })).EnsureSuccessStatusCode();
                Assert.Equal(HttpStatusCode.BadRequest, (await client.PatchAsJsonAsync(Rename,
                    new { displayName = name, email = "Other@Example.test" })).StatusCode);
                (await client.PutAsJsonAsync("/api/branch/settings", new { theme = "dark" })).EnsureSuccessStatusCode();
                break;
            case "warehouse":
                (await client.PutAsJsonAsync("/api/warehouse/profile", new { displayName = name })).EnsureSuccessStatusCode();
                (await client.PutAsJsonAsync("/api/warehouse/preferences", new { themePreference = "dark" })).EnsureSuccessStatusCode();
                break;
            case "supplier":
                (await client.PutAsJsonAsync("/api/supplier/profile", new { name, phone = "", company = "",
                    notifications = true, theme = "dark", version = 0 })).EnsureSuccessStatusCode();
                break;
            case "admin":
                (await client.PutAsJsonAsync("/api/admin/account-settings/profile",
                    new { fullName = name, phoneNumber = "" })).EnsureSuccessStatusCode();
                break;
            case "purchasing":
                Assert.Equal(HttpStatusCode.Forbidden, (await client.PatchAsJsonAsync(Rename,
                    new { displayName = name })).StatusCode);
                Assert.Equal(HttpStatusCode.Forbidden, (await client.PutAsJsonAsync("/api/admin/account-settings/profile",
                    new { fullName = name })).StatusCode);
                break;
        }

        var passwordEndpoint = role == "BranchManager" ? "/api/branch/me/change-password" : "/api/auth/change-password";
        var replacement = "Aa7!" + Guid.NewGuid().ToString("N");
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync(passwordEndpoint,
            new { currentPassword = factory.Password, newPassword = "weak" })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync(passwordEndpoint,
            new { currentPassword = factory.Password, newPassword = replacement, userId = other.Id })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsJsonAsync(passwordEndpoint,
            new { currentPassword = factory.Password, newPassword = replacement })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(Settings)).StatusCode);
        client.DefaultRequestHeaders.Authorization = null;
        client.DefaultRequestHeaders.Add("X-Aurevix-Restore", "1");
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsync(restore, null)).StatusCode);
        client.DefaultRequestHeaders.Remove("X-Aurevix-Restore");
        var login = await client.PostAsJsonAsync("/api/auth/login", new { username = user.UserName, password = replacement });
        login.EnsureSuccessStatusCode();
        var renewed = (await login.Content.ReadFromJsonAsync<LoginResponse>())!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", renewed.AccessToken);
        var updated = await client.GetFromJsonAsync<JsonElement>(Settings);
        Assert.Equal(portal == "purchasing" ? "Original Name" : name, updated.GetProperty("fullName").GetString());
        Assert.Equal(email, updated.GetProperty("email").GetString());
        using var database = new ApplicationDbContext(factory.DatabaseOptions);
        Assert.Null((await database.Users.SingleAsync(x => x.Id == other.Id)).FullName);
        if (portal == "branch")
        {
            var member = await database.BranchMembers.SingleAsync();
            Assert.Equal("dark", member.Theme);
            Assert.Equal("{}", member.ProfileDetails);
        }
        if (portal == "warehouse") Assert.Equal("dark", (await database.WarehouseUserProfiles.SingleAsync()).ThemePreference);
        if (portal == "supplier") Assert.Equal("dark", (await database.SupplierProfiles.SingleAsync()).Theme);
        using var otherClient = factory.NewClient();
        Assert.Equal(other.Id, (await factory.LoginAsync(otherClient, other)).User.Id);
    }

    [Fact]
    public async Task BranchRenameRequiresActiveMembership()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var user = await factory.CreateUserAsync("BranchStaff");
        var session = await factory.LoginAsync(client, user);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", session.AccessToken);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.PatchAsJsonAsync(Rename, new { displayName = "Name" })).StatusCode);
    }
}
