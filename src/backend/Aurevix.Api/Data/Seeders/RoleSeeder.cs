using Microsoft.AspNetCore.Identity;

namespace Aurevix.Api.Data;

public static class RoleSeeder
{
    public static IReadOnlyList<string> RoleNames { get; } =
        Array.AsReadOnly(
            new[]
            {
                "Admin",
                "BranchManager",
                "BranchStaff",
                "WarehouseManager",
                "WarehouseStaff",
                "PurchasingManager",
                "Supplier",
            }
        );

    public static async Task SeedAsync(IServiceProvider services)
    {
        using var scope = services.CreateScope();

        var roleManager = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>();

        foreach (var roleName in RoleNames)
        {
            if (!await roleManager.RoleExistsAsync(roleName))
            {
                var result = await roleManager.CreateAsync(new IdentityRole(roleName));

                if (!result.Succeeded)
                {
                    throw new InvalidOperationException(
                        $"Failed to create role {roleName}: "
                            + string.Join(", ", result.Errors.Select(e => e.Description))
                    );
                }
            }
        }
    }
}
