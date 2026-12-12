using Aurevix.Api.Auth;
using Microsoft.AspNetCore.Identity;

namespace Aurevix.Api.Data;

public static class DevExistingUserPasswordReset
{
    private static readonly HashSet<string> SupportedRoles = new(StringComparer.Ordinal)
    {
        "BranchManager",
        "BranchStaff",
        "PurchasingManager",
        "Supplier",
        "WarehouseManager",
        "WarehouseStaff"
    };

    public static async Task ResetAsync(IServiceProvider services)
    {
        if (Environment.GetEnvironmentVariable("AUREVIX_RESET_EXISTING_USER") != "1")
        {
            throw new InvalidOperationException(
                "Existing-user password reset requires AUREVIX_RESET_EXISTING_USER=1.");
        }

        using var scope = services.CreateScope();

        var userManager = scope.ServiceProvider
            .GetRequiredService<UserManager<ApplicationUser>>();

        var username = Environment.GetEnvironmentVariable(
            "AUREVIX_RESET_EXISTING_USERNAME");
        var requestedRole = Environment.GetEnvironmentVariable(
            "AUREVIX_RESET_EXISTING_ROLE");
        var newPassword = Environment.GetEnvironmentVariable(
            "AUREVIX_RESET_EXISTING_NEW_PASSWORD");

        if (string.IsNullOrWhiteSpace(username) ||
            string.IsNullOrWhiteSpace(requestedRole) ||
            string.IsNullOrWhiteSpace(newPassword))
        {
            throw new InvalidOperationException(
                "Existing username, role and new password are required.");
        }

        if (!SupportedRoles.Contains(requestedRole))
        {
            throw new InvalidOperationException(
                "Unsupported role. Existing-user password reset supports only BranchManager, BranchStaff, PurchasingManager, Supplier, WarehouseManager, or WarehouseStaff.");
        }

        var user = await userManager.FindByNameAsync(username);
        if (user is null)
        {
            throw new InvalidOperationException(
                "Existing account not found.");
        }

        if (await userManager.IsInRoleAsync(user, "Admin") ||
            requestedRole == "Admin")
        {
            throw new InvalidOperationException(
                "Admin accounts must use the Admin password reset mechanism.");
        }

        if (!await userManager.IsInRoleAsync(user, requestedRole))
        {
            throw new InvalidOperationException(
                "The existing account role does not match the requested role.");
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
                "Password updated, but account unlock failed.");
        }

        var failedCountResult =
            await userManager.ResetAccessFailedCountAsync(user);
        if (!failedCountResult.Succeeded)
        {
            throw new InvalidOperationException(
                "Password updated, but failed-attempt reset failed.");
        }

        var sessions = scope.ServiceProvider
            .GetRequiredService<AuthenticationSessionService>();
        await sessions.RevokeAllAsync(user.Id);

        Console.WriteLine(
            "Development-only existing-user password reset completed.");
    }
}
