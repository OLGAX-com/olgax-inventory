using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Admin.Access;
using Aurevix.Api.Modules.Admin.MasterData;
using Aurevix.Api.Modules.Branch;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Admin.Users;

/// <summary>
/// The work location of an account. Branch users are saved in BranchMembers and warehouse users in
/// UserLocationAssignments. Purchasing Managers and Suppliers have no location.
/// </summary>
public sealed class UserLocationService(ApplicationDbContext database, TimeProvider clock)
{
    public const string EmploymentNeedsBranchMessage =
        "This user has Branch Manager employment details and must remain assigned to a branch.";

    /// <summary>The location types a role may work in. An empty list means the role has no location.</summary>
    public static IReadOnlyList<string> AllowedLocationTypes(string role)
    {
        if (SystemRoles.IsBranchRole(role))
            return [LocationTypes.Branch];
        return SystemRoles.IsWarehouseRole(role) ? [LocationTypes.Warehouse, LocationTypes.Storage] : [];
    }

    public async Task<string?> FindErrorAsync(string role, Guid? locationId, CancellationToken ct)
    {
        if (locationId is null)
            return null;

        var allowedTypes = AllowedLocationTypes(role);
        if (allowedTypes.Count == 0)
            return "This role cannot have a location assignment.";
        var exists = await database.Locations.AnyAsync(
            x => x.Id == locationId && x.Status == MasterDataStatus.Active && allowedTypes.Contains(x.Type),
            ct
        );
        if (exists)
            return null;
        return SystemRoles.IsBranchRole(role)
            ? "Select an active branch."
            : "Select an active warehouse or storage location.";
    }

    /// <summary>Employment details belong to a branch, so such a user cannot be left without one.</summary>
    public async Task<bool> MustKeepBranchAsync(string userId, CancellationToken ct) =>
        await database.BranchMembers.AnyAsync(x => x.UserId == userId, ct)
        && await database.Set<BranchManagerEmployment>().AnyAsync(x => x.UserId == userId, ct);

    /// <summary>Changes the tracked rows. The caller saves them together with the account.</summary>
    public async Task SetAsync(string userId, string role, Guid? locationId, CancellationToken ct)
    {
        if (SystemRoles.IsBranchRole(role))
            await SetBranchAsync(userId, locationId, ct);

        // A former branch user keeps the BranchMembers row, because it holds the profile and employment history.
        await SetWarehouseAsync(userId, SystemRoles.IsWarehouseRole(role) ? locationId : null, ct);
    }

    private async Task SetBranchAsync(string userId, Guid? branchId, CancellationToken ct)
    {
        var member = await database.BranchMembers.SingleOrDefaultAsync(x => x.UserId == userId, ct);
        if (branchId is null)
        {
            if (member is not null)
                database.BranchMembers.Remove(member);
            return;
        }
        if (member is null)
        {
            member = new BranchMember { UserId = userId };
            database.BranchMembers.Add(member);
        }
        member.LocationId = branchId.Value;
    }

    private async Task SetWarehouseAsync(string userId, Guid? warehouseId, CancellationToken ct)
    {
        var assignment = await database.UserLocationAssignments.FindAsync([userId], ct);
        if (warehouseId is null)
        {
            if (assignment is not null)
                database.UserLocationAssignments.Remove(assignment);
            return;
        }
        if (assignment is null)
        {
            assignment = new UserLocationAssignment { UserId = userId };
            database.UserLocationAssignments.Add(assignment);
        }
        assignment.LocationId = warehouseId.Value;
        assignment.AssignedAtUtc = clock.GetUtcNow();
    }
}
