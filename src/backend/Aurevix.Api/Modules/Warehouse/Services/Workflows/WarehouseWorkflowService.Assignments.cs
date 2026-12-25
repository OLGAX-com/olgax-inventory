using Aurevix.Api.Auth;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse;

public sealed partial class WarehouseWorkflowService
{
    // Managed usernames are immutable. Use @username for new assignments.
    // A legacy roster label is safe only when it has a unique username mapping.
    private IQueryable<ApplicationUser> StaffAccounts() =>
        db
            .Users.AsNoTracking()
            .Where(u =>
                u.IsActive
                && u.AccountSetup == AccountSetupState.Complete
                && u.UserName != null
                && u.UserName.Length > 0
                && u.UserName.Length < 120
                && db.UserRoles.Any(ur =>
                    ur.UserId == u.Id && db.Roles.Any(r => r.Id == ur.RoleId && r.Name == SystemRoles.WarehouseStaff)
                )
                && (
                    !db.UserLocationAssignments.Any(a => a.UserId == u.Id)
                    || db.UserLocationAssignments.Any(a =>
                        a.UserId == u.Id
                        && db.Locations.Any(l =>
                            l.Id == a.LocationId
                            && l.Status == "Active"
                            && (l.Type == "Warehouse" || l.Type == "Storage")
                        )
                    )
                )
            );

    private async Task<string[]> AssignmentKeysAsync(string username, CancellationToken ct)
    {
        if (!await StaffAccounts().AnyAsync(u => u.UserName == username, ct))
            return [];
        var roster = await db
            .WarehouseStaffMembers.AsNoTracking()
            .Where(s => s.WarehouseCode == DefaultWarehouseCode)
            .Select(s => new { s.Name, s.Username })
            .ToListAsync(ct);
        return roster
            .Where(m => !string.IsNullOrWhiteSpace(m.Name) && !m.Name.StartsWith('@'))
            .GroupBy(m => m.Name, StringComparer.OrdinalIgnoreCase)
            .Where(g =>
                g.Count() == 1
                && string.Equals(g.Single().Username.TrimStart('@'), username, StringComparison.OrdinalIgnoreCase)
            )
            .Select(g => g.Single().Name)
            .Append("@" + username)
            .ToArray();
    }

    private async Task<string> ResolveAssigneeAsync(string name, CancellationToken ct)
    {
        var key = name.Trim();
        if (!key.StartsWith('@'))
        {
            var mapped = await db
                .WarehouseStaffMembers.AsNoTracking()
                .Where(m => m.WarehouseCode == DefaultWarehouseCode && m.Name == key)
                .Select(m => m.Username)
                .Take(2)
                .ToListAsync(ct);
            RequireState(mapped.Count == 1, "Select a unique warehouse staff account.");
            key = mapped[0];
        }
        var normalized = key.TrimStart('@').ToUpperInvariant();
        var user = await StaffAccounts().SingleOrDefaultAsync(u => u.NormalizedUserName == normalized, ct);
        if (user == null)
            throw new WarehouseValidationException("staffName", "Choose an active warehouse staff account.");
        return "@" + user.UserName;
    }

    private async Task EnsureAssignedAsync(string owner, string actor, string role, CancellationToken ct)
    {
        if (role == SystemRoles.WarehouseManager)
            return;
        if (!(await AssignmentKeysAsync(actor, ct)).Contains(owner))
            throw new WarehouseNotFoundException("Assigned work was not found.");
    }

    // Shift tasks are shared, except where their reference links to individually assigned work.
    private IQueryable<WarehouseStaffTask> VisibleStaffTasks(bool manager, string[] keys)
    {
        var tasks = db.WarehouseStaffTasks.Where(t => t.WarehouseCode == DefaultWarehouseCode);
        if (manager)
            return tasks;
        return tasks.Where(t =>
            !db.WarehousePickingTasks.Any(p =>
                p.WarehouseCode == t.WarehouseCode && p.TaskCode == t.ReferenceCode && !keys.Contains(p.AssignedStaff)
            )
            && !db.WarehouseRelocationTasks.Any(r =>
                r.WarehouseCode == t.WarehouseCode && r.TaskCode == t.ReferenceCode && !keys.Contains(r.AssignedStaff)
            )
            && !db.WarehouseSopFindings.Any(f =>
                f.WarehouseCode == t.WarehouseCode
                && f.FindingCode == t.ReferenceCode
                && !keys.Contains(f.AssignedStaff)
            )
        );
    }
}
