using Aurevix.Api.Modules.Admin.Users;

namespace Aurevix.Api.Modules.Admin.Access;

public static class RolePermissionRules
{
    /// <summary>The permissions shown on the Admin role screen, in display order.</summary>
    public static IReadOnlyList<string> Keys { get; } =
    [
        "userAccounts",
        "productCatalog",
        "purchaseOrders",
        "branchInventory",
        "stockRequests",
        "stockAdjustments",
        "warehouseTransfers",
        "reportsAudit",
    ];

    public static IReadOnlyList<string> Levels { get; } = ["No Access", "View Only", "Create & View", "Request Only"];

    /// <summary>A save must contain every permission exactly once. A null level means "not chosen yet".</summary>
    public static bool IsComplete(IReadOnlyCollection<SaveRolePermissionRequest?> permissions) =>
        permissions.Count == Keys.Count
        && permissions.All(item =>
            item is { Revision: >= 0 } && Keys.Contains(item.Key) && (item.Level is null || Levels.Contains(item.Level))
        )
        && permissions.Select(item => item!.Key).Distinct().Count() == Keys.Count;
}
