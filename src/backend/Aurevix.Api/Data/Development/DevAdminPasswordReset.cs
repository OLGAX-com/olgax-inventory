using Aurevix.Api.Auth;
using Microsoft.AspNetCore.Identity;

namespace Aurevix.Api.Data;

public static class DevAdminPasswordReset
{
    public static async Task ResetAsync(IServiceProvider services)
    {
        using var scope = services.CreateScope();

        var userManager = scope.ServiceProvider
            .GetRequiredService<UserManager<ApplicationUser>>();

        var username = Environment.GetEnvironmentVariable(
            "AUREVIX_RESET_ADMIN_USERNAME");

        var newPassword = Environment.GetEnvironmentVariable(
            "AUREVIX_RESET_ADMIN_NEW_PASSWORD");

        if (string.IsNullOrWhiteSpace(username) ||
            string.IsNullOrWhiteSpace(newPassword))
        {
            throw new InvalidOperationException(
                "Admin username and new password are required.");
        }

        var user = await userManager.FindByNameAsync(username);
        if (user is null)
        {
            throw new InvalidOperationException(
                "Existing Admin account not found.");
        }

        if (!await userManager.IsInRoleAsync(user, "Admin"))
        {
            throw new InvalidOperationException(
                "The existing account is not an Admin account.");
        }

        var token = await userManager.GeneratePasswordResetTokenAsync(user);
        var passwordResult = await userManager.ResetPasswordAsync(
            user, token, newPassword);

        if (!passwordResult.Succeeded)
        {
            throw new InvalidOperationException(
                string.Join("; ",
                    passwordResult.Errors.Select(error => error.Description)));
        }

        var unlockResult = await userManager.SetLockoutEndDateAsync(user, null);
        if (!unlockResult.Succeeded)
        {
            throw new InvalidOperationException(
                "Admin password updated, but account unlock failed.");
        }

        var failedCountResult =
            await userManager.ResetAccessFailedCountAsync(user);
        if (!failedCountResult.Succeeded)
        {
            throw new InvalidOperationException(
                "Admin password updated, but failed-attempt reset failed.");
        }

        var sessions = scope.ServiceProvider
            .GetRequiredService<AuthenticationSessionService>();
        await sessions.RevokeAllAsync(user.Id);

        Console.WriteLine("Development-only Admin password reset completed.");
    }
}
