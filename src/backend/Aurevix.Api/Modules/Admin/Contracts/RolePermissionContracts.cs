namespace Aurevix.Api.Modules.Admin.Users;

public sealed record RoleAccessResponse(
    string Id,
    string Name,
    string DisplayName,
    bool Assignable,
    IReadOnlyList<RolePermissionResponse> Permissions
);

public sealed record RolePermissionResponse(string Key, string? Level, int Revision);

public sealed class SaveRolePermissionsRequest
{
    public List<SaveRolePermissionRequest?> Permissions { get; set; } = [];
}

public sealed class SaveRolePermissionRequest
{
    public string Key { get; set; } = "";
    public string? Level { get; set; }
    public int Revision { get; set; }
}
