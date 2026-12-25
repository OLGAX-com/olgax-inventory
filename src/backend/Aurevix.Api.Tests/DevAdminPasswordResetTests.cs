using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Aurevix.Api.Tests;

[Collection("PasswordResetEnvironment")]
public sealed class DevAdminPasswordResetTests
{
    [Fact]
    public async Task Admin_reset_updates_password_unlocks_account_and_revokes_sessions()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var user = await factory.CreateUserAsync("Admin");
        var login = await factory.LoginAsync(client, user);

        await factory.MutateAsync(
            async (_, users) =>
            {
                var stored = await users.FindByIdAsync(user.Id);
                Assert.NotNull(stored);
                await users.AccessFailedAsync(stored!);
                await users.AccessFailedAsync(stored!);
                await users.SetLockoutEndDateAsync(stored!, DateTimeOffset.UtcNow.AddMinutes(10));
            }
        );

        var oldUsername = Environment.GetEnvironmentVariable("AUREVIX_RESET_ADMIN_USERNAME");
        var oldPassword = Environment.GetEnvironmentVariable("AUREVIX_RESET_ADMIN_NEW_PASSWORD");
        var newPassword =
            "Reset9!" + Convert.ToHexString(System.Security.Cryptography.RandomNumberGenerator.GetBytes(12));

        try
        {
            Environment.SetEnvironmentVariable("AUREVIX_RESET_ADMIN_USERNAME", user.UserName);
            Environment.SetEnvironmentVariable("AUREVIX_RESET_ADMIN_NEW_PASSWORD", newPassword);
            await DevAdminPasswordReset.ResetAsync(factory.Services);

            using var scope = factory.Services.CreateScope();
            var users = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
            var stored = await users.FindByIdAsync(user.Id);
            Assert.NotNull(stored);
            Assert.True(await users.IsInRoleAsync(stored!, "Admin"));
            Assert.True(await users.CheckPasswordAsync(stored!, newPassword));
            Assert.False(await users.IsLockedOutAsync(stored!));
            Assert.Equal(0, await users.GetAccessFailedCountAsync(stored!));

            await using var database = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var sessions = await database
                .AuthenticationSessions.Where(session => session.UserId == user.Id)
                .ToListAsync();
            Assert.All(sessions, session => Assert.NotNull(session.RevokedAtUtc));

            client.DefaultRequestHeaders.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue(
                "Bearer",
                login.AccessToken
            );
            Assert.Equal(System.Net.HttpStatusCode.Unauthorized, (await client.GetAsync("/api/auth/me")).StatusCode);
        }
        finally
        {
            Environment.SetEnvironmentVariable("AUREVIX_RESET_ADMIN_USERNAME", oldUsername);
            Environment.SetEnvironmentVariable("AUREVIX_RESET_ADMIN_NEW_PASSWORD", oldPassword);
        }
    }

    [Fact]
    public async Task Admin_reset_rejects_missing_and_non_admin_users()
    {
        using var factory = new AuthenticationFactory();
        var nonAdmin = await factory.CreateUserAsync("WarehouseManager");
        var oldUsername = Environment.GetEnvironmentVariable("AUREVIX_RESET_ADMIN_USERNAME");
        var oldPassword = Environment.GetEnvironmentVariable("AUREVIX_RESET_ADMIN_NEW_PASSWORD");

        try
        {
            Environment.SetEnvironmentVariable(
                "AUREVIX_RESET_ADMIN_USERNAME",
                "missing-admin-" + Guid.NewGuid().ToString("N")
            );
            Environment.SetEnvironmentVariable("AUREVIX_RESET_ADMIN_NEW_PASSWORD", "Reset9!Missing1");

            var missing = await Assert.ThrowsAsync<InvalidOperationException>(() =>
                DevAdminPasswordReset.ResetAsync(factory.Services)
            );
            Assert.Contains("not found", missing.Message, StringComparison.OrdinalIgnoreCase);

            Environment.SetEnvironmentVariable("AUREVIX_RESET_ADMIN_USERNAME", nonAdmin.UserName);
            var nonAdminError = await Assert.ThrowsAsync<InvalidOperationException>(() =>
                DevAdminPasswordReset.ResetAsync(factory.Services)
            );
            Assert.Contains("not an Admin", nonAdminError.Message, StringComparison.OrdinalIgnoreCase);
        }
        finally
        {
            Environment.SetEnvironmentVariable("AUREVIX_RESET_ADMIN_USERNAME", oldUsername);
            Environment.SetEnvironmentVariable("AUREVIX_RESET_ADMIN_NEW_PASSWORD", oldPassword);
        }
    }
}
