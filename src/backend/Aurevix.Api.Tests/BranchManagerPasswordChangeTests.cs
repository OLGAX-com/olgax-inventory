using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Admin.MasterData;
using Aurevix.Api.Modules.Branch;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class BranchManagerPasswordChangeTests
{
    private const string Endpoint = "/api/branch/me/change-password";

    [Fact]
    public async Task Branch_manager_changes_only_their_password_and_old_sessions_are_revoked()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var manager = await factory.CreateUserAsync("BranchManager");
        var otherManager = await factory.CreateUserAsync("BranchManager");
        var unassignedManager = await factory.CreateUserAsync("BranchManager");
        var staff = await factory.CreateUserAsync("BranchStaff");
        var unassignedClient = factory.NewClient();
        var unassignedLogin = await factory.LoginAsync(unassignedClient, unassignedManager);
        unassignedClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue(
            "Bearer",
            unassignedLogin.AccessToken
        );
        Assert.Equal(
            HttpStatusCode.Forbidden,
            (
                await unassignedClient.PostAsJsonAsync(
                    Endpoint,
                    new { currentPassword = factory.Password, newPassword = "Bb8!" + Guid.NewGuid().ToString("N") }
                )
            ).StatusCode
        );
        var branch = new Location
        {
            Code = "BR-PASSWORD",
            NormalizedCode = "BR-PASSWORD",
            Name = "Password Test Branch",
            NormalizedName = "PASSWORD TEST BRANCH",
            Type = "Branch",
            Status = "Active",
        };
        await factory.MutateAsync(
            async (database, _) =>
            {
                database.Locations.Add(branch);
                database.BranchMembers.AddRange(
                    new BranchMember { UserId = manager.Id, Location = branch },
                    new BranchMember { UserId = otherManager.Id, Location = branch },
                    new BranchMember { UserId = staff.Id, Location = branch }
                );
                await database.SaveChangesAsync();
            }
        );

        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await client.PostAsJsonAsync(Endpoint, new { currentPassword = "x", newPassword = "y" })).StatusCode
        );

        var staffLogin = await factory.LoginAsync(client, staff);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", staffLogin.AccessToken);
        Assert.Equal(
            HttpStatusCode.Forbidden,
            (
                await client.PostAsJsonAsync(
                    Endpoint,
                    new { currentPassword = factory.Password, newPassword = "Bb8!" + Guid.NewGuid().ToString("N") }
                )
            ).StatusCode
        );

        var firstLogin = await factory.LoginAsync(client, manager);
        var secondLogin = await factory.LoginAsync(client, manager);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", firstLogin.AccessToken);

        var wrongCurrent = await client.PostAsJsonAsync(
            Endpoint,
            new { currentPassword = "incorrect", newPassword = "Bb8!" + Guid.NewGuid().ToString("N") }
        );
        Assert.Equal(HttpStatusCode.BadRequest, wrongCurrent.StatusCode);
        var wrongBody = await wrongCurrent.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("Current password is incorrect.", wrongBody.GetProperty("message").GetString());
        using (var unchanged = factory.NewClient())
            Assert.Equal(
                HttpStatusCode.OK,
                (
                    await unchanged.PostAsJsonAsync(
                        "/api/auth/login",
                        new { username = manager.UserName, password = factory.Password }
                    )
                ).StatusCode
            );

        var weakPassword = await client.PostAsJsonAsync(
            Endpoint,
            new { currentPassword = factory.Password, newPassword = "weak" }
        );
        Assert.Equal(HttpStatusCode.BadRequest, weakPassword.StatusCode);

        var attemptedCrossAccountChange = await client.PostAsJsonAsync(
            Endpoint,
            new
            {
                currentPassword = factory.Password,
                newPassword = "Cc7!" + Guid.NewGuid().ToString("N"),
                userId = otherManager.Id,
            }
        );
        Assert.Equal(HttpStatusCode.BadRequest, attemptedCrossAccountChange.StatusCode);

        var newPassword = "Dd8!" + Guid.NewGuid().ToString("N");
        var changed = await client.PostAsJsonAsync(Endpoint, new { currentPassword = factory.Password, newPassword });
        Assert.Equal(HttpStatusCode.NoContent, changed.StatusCode);
        Assert.Contains(changed.Headers.GetValues("Set-Cookie"), value =>
            value.Contains("aurevix-branch-session", StringComparison.Ordinal)
            && value.Contains("expires=Thu, 01 Jan 1970", StringComparison.OrdinalIgnoreCase)
        );
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/auth/me")).StatusCode);

        using (var database = new ApplicationDbContext(factory.DatabaseOptions))
        {
            var managerSessions = await database
                .AuthenticationSessions.Where(session => session.UserId == manager.Id)
                .ToListAsync();
            Assert.NotEmpty(managerSessions);
            Assert.All(managerSessions, session => Assert.NotNull(session.RevokedAtUtc));
        }

        using var fresh = factory.NewClient();
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (
                await fresh.PostAsJsonAsync(
                    "/api/auth/login",
                    new { username = manager.UserName, password = factory.Password }
                )
            ).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.OK,
            (
                await fresh.PostAsJsonAsync(
                    "/api/auth/login",
                    new { username = manager.UserName, password = newPassword }
                )
            ).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.OK,
            (
                await fresh.PostAsJsonAsync(
                    "/api/auth/login",
                    new { username = otherManager.UserName, password = factory.Password }
                )
            ).StatusCode
        );
        unassignedClient.Dispose();
    }
}
