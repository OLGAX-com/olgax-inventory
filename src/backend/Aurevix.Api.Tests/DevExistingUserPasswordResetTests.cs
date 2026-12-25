using System.Net.Http.Headers;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Aurevix.Api.Tests;

[Collection("PasswordResetEnvironment")]
public sealed class DevExistingUserPasswordResetTests
{
    private static readonly string[] VariableNames =
    {
        "AUREVIX_RESET_EXISTING_USER",
        "AUREVIX_RESET_EXISTING_USERNAME",
        "AUREVIX_RESET_EXISTING_ROLE",
        "AUREVIX_RESET_EXISTING_NEW_PASSWORD",
    };

    [Theory]
    [InlineData("BranchManager", "sandeepa123")]
    [InlineData("BranchStaff", "nimal123")]
    [InlineData("PurchasingManager", "sakith123")]
    [InlineData("Supplier", "amaya123")]
    [InlineData("WarehouseManager", "sahiru123")]
    [InlineData("WarehouseStaff", "kapila123")]
    public async Task Supported_non_admin_roles_reset_successfully(string role, string username)
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var user = await factory.CreateUserAsync(role);
        user.UserName = username;
        await factory.MutateAsync(
            async (database, users) =>
            {
                var stored = await users.FindByIdAsync(user.Id);
                Assert.NotNull(stored);
                stored!.UserName = username;
                stored.NormalizedUserName = username.ToUpperInvariant();
                await database.SaveChangesAsync();
            }
        );

        var login = await factory.LoginAsync(client, user);
        await factory.MutateAsync(
            async (_, users) =>
            {
                var stored = await users.FindByIdAsync(user.Id);
                Assert.NotNull(stored);
                await users.AccessFailedAsync(stored!);
                await users.SetLockoutEndDateAsync(stored!, DateTimeOffset.UtcNow.AddMinutes(10));
            }
        );

        var newPassword =
            "Reset9!" + Convert.ToHexString(System.Security.Cryptography.RandomNumberGenerator.GetBytes(12));
        await WithVariablesAsync(username, role, newPassword, async () =>
        {
            await DevExistingUserPasswordReset.ResetAsync(factory.Services);

            using var scope = factory.Services.CreateScope();
            var users = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
            var stored = await users.FindByNameAsync(username);
            Assert.NotNull(stored);
            Assert.True(await users.CheckPasswordAsync(stored!, newPassword));
            Assert.True(await users.IsInRoleAsync(stored!, role));
            Assert.False(await users.IsInRoleAsync(stored!, "Admin"));
            Assert.False(await users.IsLockedOutAsync(stored!));
            Assert.Equal(0, await users.GetAccessFailedCountAsync(stored!));

            await using var database = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            Assert.All(
                await database.AuthenticationSessions.Where(session => session.UserId == user.Id).ToListAsync(),
                session => Assert.NotNull(session.RevokedAtUtc)
            );

            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", login.AccessToken);
            Assert.Equal(System.Net.HttpStatusCode.Unauthorized, (await client.GetAsync("/api/auth/me")).StatusCode);
        });
    }

    [Fact]
    public async Task Invalid_username_is_rejected()
    {
        using var factory = new AuthenticationFactory();
        _ = factory.Services;
        await WithVariablesAsync(
            "missing-" + Guid.NewGuid().ToString("N"),
            "Supplier",
            "Reset9!ValidPassword1",
            async () =>
            {
                var error = await Assert.ThrowsAsync<InvalidOperationException>(() =>
                    DevExistingUserPasswordReset.ResetAsync(factory.Services)
                );
                Assert.Contains("account not found", error.Message, StringComparison.OrdinalIgnoreCase);
            }
        );
    }

    [Fact]
    public async Task Incorrect_role_is_rejected()
    {
        using var factory = new AuthenticationFactory();
        var user = await factory.CreateUserAsync("Supplier");
        await WithVariablesAsync(user.UserName!, "PurchasingManager", "Reset9!ValidPassword1", async () =>
        {
            var error = await Assert.ThrowsAsync<InvalidOperationException>(() =>
                DevExistingUserPasswordReset.ResetAsync(factory.Services)
            );
            Assert.Contains("does not match", error.Message, StringComparison.OrdinalIgnoreCase);
        });
    }

    [Theory]
    [InlineData("Admin")]
    [InlineData("UnknownRole")]
    public async Task Unsupported_or_Admin_role_is_rejected(string role)
    {
        using var factory = new AuthenticationFactory();
        _ = factory.Services;
        await WithVariablesAsync("existing-user", role, "Reset9!ValidPassword1", async () =>
        {
            var error = await Assert.ThrowsAsync<InvalidOperationException>(() =>
                DevExistingUserPasswordReset.ResetAsync(factory.Services)
            );
            Assert.True(
                error.Message.Contains("Admin", StringComparison.OrdinalIgnoreCase)
                    || error.Message.Contains("Unsupported", StringComparison.OrdinalIgnoreCase)
            );
        });
    }

    [Fact]
    public async Task Password_policy_failure_is_rejected()
    {
        using var factory = new AuthenticationFactory();
        var user = await factory.CreateUserAsync("BranchStaff");
        await WithVariablesAsync(user.UserName!, "BranchStaff", "weak", async () =>
        {
            var error = await Assert.ThrowsAsync<InvalidOperationException>(() =>
                DevExistingUserPasswordReset.ResetAsync(factory.Services)
            );
            Assert.True(error.Message.Length > 0);
        });
    }

    [Fact]
    public async Task Missing_flag_prevents_reset()
    {
        using var factory = new AuthenticationFactory();
        var saved = SaveAndClearVariables();
        try
        {
            var error = await Assert.ThrowsAsync<InvalidOperationException>(() =>
                DevExistingUserPasswordReset.ResetAsync(factory.Services)
            );
            Assert.Contains("AUREVIX_RESET_EXISTING_USER=1", error.Message);
        }
        finally
        {
            RestoreVariables(saved);
        }
    }

    private static async Task WithVariablesAsync(string username, string role, string password, Func<Task> action)
    {
        var saved = SaveAndClearVariables();
        try
        {
            Environment.SetEnvironmentVariable("AUREVIX_RESET_EXISTING_USER", "1");
            Environment.SetEnvironmentVariable("AUREVIX_RESET_EXISTING_USERNAME", username);
            Environment.SetEnvironmentVariable("AUREVIX_RESET_EXISTING_ROLE", role);
            Environment.SetEnvironmentVariable("AUREVIX_RESET_EXISTING_NEW_PASSWORD", password);
            await action();
        }
        finally
        {
            RestoreVariables(saved);
        }
    }

    private static Dictionary<string, string?> SaveAndClearVariables()
    {
        var saved = VariableNames.ToDictionary(name => name, name => Environment.GetEnvironmentVariable(name));
        foreach (var name in VariableNames)
            Environment.SetEnvironmentVariable(name, null);
        return saved;
    }

    private static void RestoreVariables(IReadOnlyDictionary<string, string?> saved)
    {
        foreach (var (name, value) in saved)
            Environment.SetEnvironmentVariable(name, value);
    }
}
