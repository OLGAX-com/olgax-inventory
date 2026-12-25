namespace Aurevix.Api.Auth;

/// <summary>The seven account roles. RoleSeeder creates them and every permission check uses these names.</summary>
public static class SystemRoles
{
    public const string Admin = "Admin";
    public const string BranchManager = "BranchManager";
    public const string BranchStaff = "BranchStaff";
    public const string PurchasingManager = "PurchasingManager";
    public const string WarehouseManager = "WarehouseManager";
    public const string WarehouseStaff = "WarehouseStaff";
    public const string Supplier = "Supplier";

    // [Authorize(Roles = ...)] accepts a comma-separated list.
    public const string BranchUsers = BranchManager + "," + BranchStaff;
    public const string WarehouseUsers = WarehouseManager + "," + WarehouseStaff;

    public static IReadOnlyList<string> All { get; } =
    [Admin, BranchManager, BranchStaff, PurchasingManager, WarehouseManager, WarehouseStaff, Supplier];

    /// <summary>Admin accounts are created only by the setup command, never from the Admin screens.</summary>
    public static IReadOnlyList<string> Assignable { get; } = All.Where(role => role != Admin).ToArray();

    public static bool IsBranchRole(string? role) => role is BranchManager or BranchStaff;

    public static bool IsWarehouseRole(string? role) => role is WarehouseManager or WarehouseStaff;

    public static string DisplayName(string role) =>
        role switch
        {
            BranchManager => "Branch Manager",
            BranchStaff => "Branch Staff",
            PurchasingManager => "Purchasing Manager",
            WarehouseManager => "Warehouse Manager",
            WarehouseStaff => "Warehouse Staff",
            _ => role,
        };
}
