
using Aurevix.Api.Auth;
using Microsoft.AspNetCore.Identity;

namespace Aurevix.Api.Data;

public static class DevPasswordReset
{
    public static async Task ResetAsync(
        IServiceProvider services)
    {
        using var scope = services.CreateScope();

        var userManager = scope.ServiceProvider
            .GetRequiredService<UserManager<ApplicationUser>>();

        var username = Environment.GetEnvironmentVariable(
            "AUREVIX_RESET_USERNAME");

        var newPassword = Environment.GetEnvironmentVariable(
            "AUREVIX_RESET_NEW_PASSWORD");

        if (string.IsNullOrWhiteSpace(username) ||
            string.IsNullOrWhiteSpace(newPassword))
        {
            throw new InvalidOperationException(
                "Username and new password are required.");
        }

        var user = await userManager.FindByNameAsync(username);

        if (user == null ||
            !await userManager.IsInRoleAsync(
                user, "WarehouseManager"))
        {
            throw new InvalidOperationException(
                "Warehouse Manager account not found.");
        }

        // Generate an Identity password reset token
        var token =
            await userManager.GeneratePasswordResetTokenAsync(user);

        // Reset the password securely
        var result = await userManager.ResetPasswordAsync(
            user, token, newPassword);

        if (!result.Succeeded)
        {
            throw new InvalidOperationException(
                string.Join("; ",
                    result.Errors.Select(e => e.Description)));
        }

        // Clear account lockout
        var unlockResult =
            await userManager.SetLockoutEndDateAsync(user, null);

        if (!unlockResult.Succeeded)
        {
            throw new InvalidOperationException(
                "Password updated, but account unlock failed.");
        }

        var resetResult =
            await userManager.ResetAccessFailedCountAsync(user);

        if (!resetResult.Succeeded)
        {
            throw new InvalidOperationException(
                "Password updated, but failed-attempt reset failed.");
        }

        Console.WriteLine(
            "Warehouse Manager password reset successfully.");
    }
}
