using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Branch;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class AdminUserManagementIntegrationTests
{
    [Fact]
    public async Task Admin_user_and_role_apis_keep_AdminAccess_and_fixed_Identity_roles()
    {
        using var factory = new AuthenticationFactory();
        using var anonymous = factory.NewClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.GetAsync("/api/admin/users")).StatusCode);

        foreach (
            var role in new[]
            {
                "BranchManager",
                "BranchStaff",
                "PurchasingManager",
                "WarehouseManager",
                "WarehouseStaff",
                "Supplier",
            }
        )
        {
            using var client = factory.NewClient();
            var user = await factory.CreateUserAsync(role);
            await SignInAsync(factory, client, user);
            Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/admin/users/roles")).StatusCode);
        }

        using var adminClient = factory.NewClient();
        await SignInAsync(factory, adminClient, await factory.CreateUserAsync());
        var roles = await adminClient.GetFromJsonAsync<JsonElement>("/api/admin/users/roles");
        Assert.Equal(7, roles.GetArrayLength());
        Assert.All(roles.EnumerateArray(), role => Assert.True(role.TryGetProperty("assignable", out _)));
        Assert.False(
            roles
                .EnumerateArray()
                .Single(role => role.GetProperty("name").GetString() == "Admin")
                .GetProperty("assignable")
                .GetBoolean()
        );
    }

    [Fact]
    public async Task Branch_account_creation_uses_BranchMembers_and_preserves_first_login_setup()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        await SignInAsync(factory, client, await factory.CreateUserAsync());
        var branch = await CreateLocationAsync(client, "Branch", null);
        var username = "phase2-branch-" + Guid.NewGuid().ToString("N");

        var response = await client.PostAsJsonAsync(
            "/api/admin/users",
            new
            {
                fullName = "Phase Two Branch User",
                username,
                workEmail = username + "@example.test",
                role = "BranchStaff",
                accountStatus = "Active",
                locationId = branch,
                temporaryPassword = factory.Password,
                confirmTemporaryPassword = factory.Password,
            }
        );

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var account = (await response.Content.ReadFromJsonAsync<UserReply>())!;
        Assert.Equal("BranchStaff", account.Role);
        Assert.Equal(branch, account.LocationId);
        Assert.True(account.SetupRequired);
        await using var database = new ApplicationDbContext(factory.DatabaseOptions);
        Assert.Equal(
            AccountSetupState.PasswordRequired,
            (await database.Users.SingleAsync(item => item.Id == account.Id)).AccountSetup
        );
        Assert.True(
            await database.BranchMembers.AnyAsync(item => item.UserId == account.Id && item.LocationId == branch)
        );
        Assert.False(await database.UserLocationAssignments.AnyAsync(item => item.UserId == account.Id));
    }

    [Fact]
    public async Task Role_and_location_change_revoke_sessions_and_keep_Branch_workspace_membership_history()
    {
        using var factory = new AuthenticationFactory();
        using var admin = factory.NewClient();
        await SignInAsync(factory, admin, await factory.CreateUserAsync());
        var target = await factory.CreateUserAsync("BranchStaff");
        var branch = await CreateLocationAsync(admin, "Branch", null);
        var nextBranch = await CreateLocationAsync(admin, "Branch", null);
        var warehouse = await CreateLocationAsync(admin, "Warehouse", null);
        await factory.MutateAsync(
            async (database, _) =>
            {
                database.BranchMembers.Add(new BranchMember { UserId = target.Id, LocationId = branch });
                var account = await database.Users.SingleAsync(item => item.Id == target.Id);
                account.FullName = "Phase Two Assignment User";
                account.Email = "phase2-" + Guid.NewGuid().ToString("N") + "@example.test";
                account.NormalizedEmail = account.Email.ToUpperInvariant();
                await database.SaveChangesAsync();
            }
        );

        using var targetClient = factory.NewClient();
        await SignInAsync(factory, targetClient, target);
        var current = (await admin.GetFromJsonAsync<UserReply>($"/api/admin/users/{target.Id}"))!;
        var locationUpdate = await admin.PutAsJsonAsync(
            $"/api/admin/users/{target.Id}",
            new
            {
                fullName = current.FullName,
                workEmail = current.WorkEmail,
                phoneNumber = current.PhoneNumber,
                role = "BranchStaff",
                accountStatus = "Active",
                locationId = nextBranch,
                expectedConcurrencyStamp = current.ConcurrencyStamp,
            }
        );
        Assert.True(
            locationUpdate.StatusCode == HttpStatusCode.OK,
            $"{locationUpdate.StatusCode}: {await locationUpdate.Content.ReadAsStringAsync()}"
        );
        Assert.Equal(HttpStatusCode.Unauthorized, (await targetClient.GetAsync("/api/auth/me")).StatusCode);
        var afterLocation = (await locationUpdate.Content.ReadFromJsonAsync<UserReply>())!;
        var newSession = await factory.LoginAsync(targetClient, target);
        targetClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue(
            "Bearer",
            newSession.AccessToken
        );

        var response = await admin.PutAsJsonAsync(
            $"/api/admin/users/{target.Id}",
            new
            {
                fullName = afterLocation.FullName,
                workEmail = afterLocation.WorkEmail,
                phoneNumber = afterLocation.PhoneNumber,
                role = "WarehouseStaff",
                accountStatus = "Active",
                locationId = warehouse,
                expectedConcurrencyStamp = afterLocation.ConcurrencyStamp,
            }
        );

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await targetClient.GetAsync("/api/auth/me")).StatusCode);
        var updated = (await response.Content.ReadFromJsonAsync<UserReply>())!;
        Assert.Equal(warehouse, updated.LocationId);
        await using var verify = new ApplicationDbContext(factory.DatabaseOptions);
        Assert.True(
            await verify.BranchMembers.AnyAsync(item => item.UserId == target.Id && item.LocationId == nextBranch)
        );
        Assert.Equal(
            warehouse,
            (await verify.UserLocationAssignments.SingleAsync(item => item.UserId == target.Id)).LocationId
        );
    }

    [Fact]
    public async Task Persisted_role_settings_use_concurrency_but_do_not_grant_API_authorization()
    {
        using var factory = new AuthenticationFactory();
        using var admin = factory.NewClient();
        await SignInAsync(factory, admin, await factory.CreateUserAsync());
        var roles = await admin.GetFromJsonAsync<JsonElement>("/api/admin/users/roles");
        var role = roles.EnumerateArray().Single(item => item.GetProperty("name").GetString() == "BranchStaff");
        var permissions = role.GetProperty("permissions")
            .EnumerateArray()
            .Select(item => new
            {
                key = item.GetProperty("key").GetString(),
                level = item.GetProperty("key").GetString() == "purchaseOrders" ? "Create & View" : (string?)null,
                revision = item.GetProperty("revision").GetInt32(),
            })
            .ToArray();

        var saved = await admin.PutAsJsonAsync("/api/admin/users/roles/BranchStaff/permissions", new { permissions });
        Assert.Equal(HttpStatusCode.NoContent, saved.StatusCode);
        Assert.Equal(
            HttpStatusCode.Conflict,
            (
                await admin.PutAsJsonAsync("/api/admin/users/roles/BranchStaff/permissions", new { permissions })
            ).StatusCode
        );
        var accessEvents = await admin.GetFromJsonAsync<AuditPage>(
            "/api/admin/audit-events?category=access&period=all"
        );
        var settingsEvent = Assert.Single(accessEvents!.Items);
        Assert.Equal("AdminRolePermissionsChanged", settingsEvent.Code);
        Assert.Equal("Role permission settings changed", settingsEvent.Title);
        var settingsDetails = await admin.GetFromJsonAsync<AuditEventDetails>(
            $"/api/admin/audit-events/{settingsEvent.Id}"
        );
        Assert.Equal(new[] { "permissions" }, settingsDetails!.ChangedFields);

        using var branchClient = factory.NewClient();
        await SignInAsync(factory, branchClient, await factory.CreateUserAsync("BranchStaff"));
        Assert.Equal(HttpStatusCode.Forbidden, (await branchClient.GetAsync("/api/admin/users")).StatusCode);
        Assert.Equal(
            HttpStatusCode.Forbidden,
            (await branchClient.GetAsync("/api/purchasing/purchase-orders/drafts")).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.Forbidden,
            (await branchClient.GetAsync("/api/warehouse/kpi/dashboard")).StatusCode
        );
    }

    [PostgresFact]
    public async Task PostgreSQL_Admin_assignments_and_permission_settings_apply_on_the_reconciled_model()
    {
        using var factory = new AuthenticationFactory(postgres: true);
        using var admin = factory.NewClient();
        await SignInAsync(factory, admin, await factory.CreateUserAsync());
        var warehouse = await CreateLocationAsync(admin, "Warehouse", null);
        var target = await factory.CreateUserAsync("WarehouseStaff");
        using var targetClient = factory.NewClient();
        await SignInAsync(factory, targetClient, target);
        var current = (await admin.GetFromJsonAsync<UserReply>($"/api/admin/users/{target.Id}"))!;
        var update = await admin.PutAsJsonAsync(
            $"/api/admin/users/{target.Id}",
            new
            {
                fullName = "PG Phase Two User",
                workEmail = "pg-phase2-" + Guid.NewGuid().ToString("N") + "@example.test",
                role = "WarehouseStaff",
                accountStatus = "Active",
                locationId = warehouse,
                expectedConcurrencyStamp = current.ConcurrencyStamp,
            }
        );
        Assert.Equal(HttpStatusCode.OK, update.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await targetClient.GetAsync("/api/auth/me")).StatusCode);
        await using var database = new ApplicationDbContext(factory.DatabaseOptions);
        Assert.Equal(
            warehouse,
            (await database.UserLocationAssignments.SingleAsync(item => item.UserId == target.Id)).LocationId
        );
        Assert.False(database.Database.HasPendingModelChanges());
    }

    private static async Task SignInAsync(
        AuthenticationFactory factory,
        HttpClient client,
        Aurevix.Api.Auth.ApplicationUser user
    )
    {
        var login = await factory.LoginAsync(client, user);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", login.AccessToken);
    }

    private static async Task<Guid> CreateLocationAsync(HttpClient client, string type, Guid? parentId)
    {
        var response = await client.PostAsJsonAsync(
            "/api/admin/locations",
            new
            {
                name = "Phase Two " + type + " " + Guid.NewGuid().ToString("N"),
                type,
                status = "Active",
                code = "",
                parentId,
                address = "",
                description = "",
            }
        );
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        using var body = await response.Content.ReadFromJsonAsync<JsonDocument>();
        return body!.RootElement.GetProperty("id").GetGuid();
    }

    private sealed record UserReply(
        string Id,
        string FullName,
        string WorkEmail,
        string Role,
        Guid? LocationId,
        string? PhoneNumber,
        string ConcurrencyStamp,
        bool SetupRequired
    );
}
