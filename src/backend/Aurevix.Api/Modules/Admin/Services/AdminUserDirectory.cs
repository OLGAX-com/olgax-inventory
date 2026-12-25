using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Admin.MasterData;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Admin.Users;

/// <summary>Reads accounts with their role and location for the Admin screens.</summary>
public sealed class AdminUserDirectory(ApplicationDbContext database)
{
    public Task<IReadOnlyList<AdminUserResponse>> GetAllAsync(CancellationToken ct) => LoadAsync(database.Users, ct);

    public async Task<AdminUserResponse?> FindAsync(string id, CancellationToken ct) =>
        (await LoadAsync(database.Users.Where(user => user.Id == id), ct)).SingleOrDefault();

    /// <summary>Uses four queries for any number of accounts, instead of several queries per account.</summary>
    private async Task<IReadOnlyList<AdminUserResponse>> LoadAsync(
        IQueryable<ApplicationUser> selected,
        CancellationToken ct
    )
    {
        var users = await selected.AsNoTracking().OrderBy(user => user.UserName).ToListAsync(ct);
        var roles = await (
            from user in selected
            join link in database.UserRoles on user.Id equals link.UserId
            join role in database.Roles on link.RoleId equals role.Id
            select new { user.Id, role.Name }
        ).ToListAsync(ct);
        var branches = await (
            from user in selected
            join member in database.BranchMembers on user.Id equals member.UserId
            select new { user.Id, member.Location }
        )
            .AsNoTracking()
            .ToDictionaryAsync(x => x.Id, x => x.Location, ct);
        var warehouses = await (
            from user in selected
            join assignment in database.UserLocationAssignments on user.Id equals assignment.UserId
            join location in database.Locations on assignment.LocationId equals location.Id
            select new { user.Id, Location = location }
        )
            .AsNoTracking()
            .ToDictionaryAsync(x => x.Id, x => x.Location, ct);

        var roleByUser = roles
            .Where(x => SystemRoles.All.Contains(x.Name))
            .GroupBy(x => x.Id)
            .ToDictionary(group => group.Key, group => group.First().Name!);
        return users
            .Select(user =>
            {
                var role = roleByUser.GetValueOrDefault(user.Id, "");
                var location =
                    SystemRoles.IsBranchRole(role) ? branches.GetValueOrDefault(user.Id)
                    : SystemRoles.IsWarehouseRole(role) ? warehouses.GetValueOrDefault(user.Id)
                    : null;
                return ToResponse(user, role, location);
            })
            .ToArray();
    }

    private static AdminUserResponse ToResponse(ApplicationUser user, string role, Location? location) =>
        new(
            user.Id,
            user.FullName ?? "",
            user.UserName ?? "",
            user.Email ?? "",
            user.PhoneNumber ?? "",
            role,
            user.IsActive ? AccountStatus.Active : AccountStatus.Inactive,
            user.EmailConfirmed,
            location?.Id,
            location?.Name,
            location?.Type,
            user.ConcurrencyStamp ?? "",
            user.AccountSetup != AccountSetupState.Complete
        );
}
