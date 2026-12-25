using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Branch;

public static class BranchDevAccounts
{
    internal static async Task Run(WebApplication app, bool list)
    {
        if (!app.Environment.IsDevelopment() || app.Configuration["AUREVIX_DATABASE_TARGET"] != "neon-development")
            throw new InvalidOperationException("Choose Development and the neon-development target.");
        using var scope = app.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var locations = db.Locations.Where(x => x.Type == "Branch" && x.Status == "Active");
        if (list)
        {
            foreach (var location in await locations.OrderBy(x => x.Code).ToListAsync())
                Console.WriteLine($"{location.Code}  {location.Name}");
            return;
        }
        await ProvisionAsync(
            db,
            scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>(),
            Environment.GetEnvironmentVariable("AUREVIX_BRANCH_CODE"),
            Environment.GetEnvironmentVariable("AUREVIX_MANAGER_PASSWORD"),
            Environment.GetEnvironmentVariable("AUREVIX_STAFF_PASSWORD"),
            Environment.GetEnvironmentVariable("AUREVIX_MANAGER_BRANCH_CODE"),
            Environment.GetEnvironmentVariable("AUREVIX_STAFF_BRANCH_CODE")
        );
    }

    public static async Task ProvisionAsync(
        ApplicationDbContext db,
        UserManager<ApplicationUser> users,
        string? code,
        string? managerPassword,
        string? staffPassword,
        string? managerBranchCode = null,
        string? staffBranchCode = null
    )
    {
        managerBranchCode = string.IsNullOrWhiteSpace(managerBranchCode) ? code : managerBranchCode;
        staffBranchCode = string.IsNullOrWhiteSpace(staffBranchCode) ? code : staffBranchCode;
        if (string.IsNullOrWhiteSpace(managerBranchCode) || string.IsNullOrWhiteSpace(staffBranchCode))
            throw new InvalidOperationException("Select an active development branch for each test account.");
        var branches = await db
            .Locations.Where(x =>
                x.Type == "Branch" && x.Status == "Active" && (x.Code == managerBranchCode || x.Code == staffBranchCode)
            )
            .ToDictionaryAsync(x => x.Code);
        if (
            !branches.TryGetValue(managerBranchCode, out var managerBranch)
            || !branches.TryGetValue(staffBranchCode, out var staffBranch)
        )
            throw new InvalidOperationException("Select existing active development branches for both test accounts.");
        await using var transaction = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable);
        foreach (
            var (username, role, name, password, branch) in new[]
            {
                (
                    "branchmanager_test",
                    SystemRoles.BranchManager,
                    "Branch Manager Test",
                    managerPassword,
                    managerBranch
                ),
                ("branchstaff_test", SystemRoles.BranchStaff, "Branch Staff Test", staffPassword, staffBranch),
            }
        )
        {
            var existing = await users.FindByNameAsync(username);
            if (existing != null)
            {
                if (
                    !existing.IsActive
                    || !(await users.GetRolesAsync(existing)).SequenceEqual(new[] { role })
                    || !await db.BranchMembers.AnyAsync(x => x.UserId == existing.Id && x.LocationId == branch.Id)
                )
                    throw new InvalidOperationException(
                        $"Existing {username} has conflicting assignments. Review it manually."
                    );
                continue;
            }
            if (password == null || password.Length < 8 || managerPassword == staffPassword)
                throw new InvalidOperationException("Supply distinct passwords of at least 8 characters.");
            var user = new ApplicationUser
            {
                UserName = username,
                FullName = name,
                IsActive = true,
                LockoutEnabled = true,
            };
            var result = await users.CreateAsync(user, password);
            if (!result.Succeeded)
                throw new InvalidOperationException(string.Join(", ", result.Errors.Select(x => x.Code)));
            var assigned = await users.AddToRoleAsync(user, role);
            if (!assigned.Succeeded)
                throw new InvalidOperationException("Role assignment failed.");
            db.BranchMembers.Add(new() { UserId = user.Id, LocationId = branch.Id });
            await db.SaveChangesAsync();
        }
        await transaction.CommitAsync();
        Console.WriteLine(
            $"Development accounts verified for {managerBranch.Code} (manager) and {staffBranch.Code} (staff)."
        );
    }
}
