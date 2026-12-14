namespace Aurevix.Api.Modules.Admin.Access;

// Warehouse role assignment is stored separately because BranchMembers is the
// Branch workspace membership/profile record and already owns Branch location.
public sealed class UserLocationAssignment
{
    public string UserId { get; set; } = "";
    public Guid LocationId { get; set; }
    public DateTimeOffset AssignedAtUtc { get; set; }
}

// These values are configuration only; API authorization remains Identity-role based.
public sealed class RolePermissionSetting
{
    public string RoleId { get; set; } = "";
    public string PermissionKey { get; set; } = "";
    public string? Level { get; set; }
    public int Revision { get; set; } = 1;
}
