
using Aurevix.Api.Auth;
using Microsoft.AspNetCore.Identity;

namespace Aurevix.Api.Data;

public static class AdminSeeder
{
    public static async Task SeedAsync(
        IServiceProvider services)
    {
        using var scope = services.CreateScope();

        var userManager = scope.ServiceProvider
            .GetRequiredService<UserManager<ApplicationUser>>();

        var roleManager = scope.ServiceProvider
            .GetRequiredService<RoleManager<IdentityRole>>();

        // Read username and password
        var username = Environment.GetEnvironmentVariable(
            "AUREVIX_ADMIN_USERNAME");

        var password = Environment.GetEnvironmentVariable(
            "AUREVIX_ADMIN_PASSWORD");

        if (string.IsNullOrWhiteSpace(username) ||
            string.IsNullOrWhiteSpace(password))
        {
            throw new InvalidOperationException(
                "Admin username or password is missing.");
        }

        // Check Admin role
        if (!await roleManager.RoleExistsAsync("Admin"))
        {
            throw new InvalidOperationException(
                "Admin role does not exist.");
        }

        // Check existing username
        var existingUser =
            await userManager.FindByNameAsync(username);

        if (existingUser != null)
        {
            throw new InvalidOperationException(
                "Admin username already exists.");
        }

        // Create Admin account
        var admin = new ApplicationUser
        {
            UserName = username,
            LockoutEnabled = true
        };

        var result = await userManager.CreateAsync(
            admin, password);

        if (!result.Succeeded)
        {
            throw new InvalidOperationException(
                string.Join("; ",
                    result.Errors.Select(e => e.Description)));
        }

        // Assign Admin role
        var roleResult = await userManager.AddToRoleAsync(
            admin, "Admin");

        if (!roleResult.Succeeded)
        {
            await userManager.DeleteAsync(admin);

            throw new InvalidOperationException(
                "Failed to assign Admin role.");
        }

        Console.WriteLine(
            "Initial Admin account created successfully.");
    }
}
