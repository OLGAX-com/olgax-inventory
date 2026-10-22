
using Aurevix.Api.Auth;
using Microsoft.AspNetCore.Identity;

namespace Aurevix.Api.Data;

public static class DevUserSeeder
{
    private static readonly string[] AllowedRoles =
    {
        "BranchManager",
        "BranchStaff",
        "WarehouseManager",
        "WarehouseStaff",
        "PurchasingManager",
        "Supplier"
    };

    public static async Task SeedAsync(
        IServiceProvider services)
    {
        using var scope = services.CreateScope();

        var userManager = scope.ServiceProvider
            .GetRequiredService<UserManager<ApplicationUser>>();

        var roleManager = scope.ServiceProvider
            .GetRequiredService<RoleManager<IdentityRole>>();

        var username = Environment.GetEnvironmentVariable(
            "AUREVIX_NEW_USERNAME")?.Trim();

        var password = Environment.GetEnvironmentVariable(
            "AUREVIX_NEW_PASSWORD");

        var role = Environment.GetEnvironmentVariable(
            "AUREVIX_NEW_ROLE")?.Trim();

        // Check required inputs
        if (string.IsNullOrWhiteSpace(username) ||
            string.IsNullOrWhiteSpace(password) ||
            string.IsNullOrWhiteSpace(role))
        {
            throw new InvalidOperationException(
                "Username, password and role are required.");
        }

        // Only predefined non-admin roles are allowed
        if (!AllowedRoles.Contains(role))
        {
            throw new InvalidOperationException(
                "Invalid role for development user creation.");
        }

        if (!await roleManager.RoleExistsAsync(role))
        {
            throw new InvalidOperationException(
                "Role does not exist in database.");
        }

        // Prevent duplicate usernames
        var existingUser =
            await userManager.FindByNameAsync(username);

        if (existingUser != null)
        {
            throw new InvalidOperationException(
                "Username already exists.");
        }

        // Create user using ASP.NET Core Identity
        var user = new ApplicationUser
        {
            UserName = username,
            LockoutEnabled = true
        };

        var result = await userManager.CreateAsync(
            user, password);

        if (!result.Succeeded)
        {
            throw new InvalidOperationException(
                "User creation failed: " +
                string.Join("; ",
                    result.Errors.Select(e => e.Description)));
        }

        // Assign the requested role
        var roleResult = await userManager.AddToRoleAsync(
            user, role);

        if (!roleResult.Succeeded)
        {
            await userManager.DeleteAsync(user);

            throw new InvalidOperationException(
                "Failed to assign user role.");
        }

        Console.WriteLine(
            $"User '{username}' created with role '{role}'.");
    }
}
