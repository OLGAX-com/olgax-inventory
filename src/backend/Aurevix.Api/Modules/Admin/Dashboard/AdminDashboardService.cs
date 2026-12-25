using Aurevix.Api.Data;
using Aurevix.Api.Modules.Purchasing.Orders;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Admin.Dashboard;

public sealed class AdminDashboardService(ApplicationDbContext database, TimeProvider clock)
{
    private const int RecentActivityLimit = 5;

    private static readonly IReadOnlyDictionary<string, string> ActivityTitles = new Dictionary<string, string>(
        StringComparer.Ordinal
    )
    {
        ["LoginSucceeded"] = "Signed in",
        ["LoginRejected"] = "Sign-in rejected",
        ["AccountLocked"] = "Account locked",
        ["MfaRequired"] = "Sign-in requires MFA",
        ["LogoutSucceeded"] = "Signed out",
        ["PasswordChanged"] = "Password changed",
        ["ProfileUpdated"] = "Profile updated",
        ["AdminAccountCreated"] = "Account created",
        ["AdminAccountUpdated"] = "Account updated",
        ["AdminAccountStatusChanged"] = "Account status changed",
        ["AdminAccountRoleChanged"] = "Account role changed",
        ["AdminRolePermissionsChanged"] = "Role permissions changed",
        ["EmailVerified"] = "Email verified",
        ["PasswordRecoveryRequested"] = "Password recovery requested",
        ["PasswordRecovered"] = "Password recovered",
        ["AdminAccessDenied"] = "Admin access denied",
        ["LocationCreated"] = "Location created",
        ["LocationUpdated"] = "Location updated",
        ["ReferenceCreated"] = "Catalog reference created",
        ["ReferenceUpdated"] = "Catalog reference updated",
        ["ReferenceStatusChanged"] = "Catalog reference status changed",
        ["ProductCreated"] = "Product created",
        ["ProductUpdated"] = "Product updated",
    };

    public async Task<AdminDashboardResponse> GetAsync(CancellationToken cancellationToken)
    {
        var products = await database.Products.AsNoTracking().LongCountAsync(cancellationToken);
        var activeUsers = await database.Users.AsNoTracking().LongCountAsync(user => user.IsActive, cancellationToken);
        var activeBranches = await database
            .Locations.AsNoTracking()
            .LongCountAsync(location => location.Type == "Branch" && location.Status == "Active", cancellationToken);
        var activeWarehouses = await database
            .Locations.AsNoTracking()
            .LongCountAsync(location => location.Type == "Warehouse" && location.Status == "Active", cancellationToken);
        var draftOrders = await database
            .PurchaseOrders.AsNoTracking()
            .LongCountAsync(order => order.Status == PurchaseOrder.DraftStatus, cancellationToken);

        var activityRows = await database
            .AuditEvents.AsNoTracking()
            .OrderByDescending(item => item.OccurredAtUtc)
            .ThenByDescending(item => item.Id)
            .Take(RecentActivityLimit)
            .Select(item => new
            {
                item.Id,
                item.Code,
                item.Category,
                item.Outcome,
                item.OccurredAtUtc,
            })
            .ToListAsync(cancellationToken);

        var activity = activityRows
            .Select(item => new DashboardActivity(
                item.Id,
                ActivityTitles.GetValueOrDefault(item.Code, "System activity recorded"),
                SafeCategory(item.Category),
                SafeOutcome(item.Outcome),
                DateTime.SpecifyKind(item.OccurredAtUtc, DateTimeKind.Utc)
            ))
            .ToArray();

        return new AdminDashboardResponse(
            clock.GetUtcNow().UtcDateTime,
            Available(products, "Product records; excludes variants and SKU records."),
            Available(activeUsers, "Active Identity user accounts."),
            Available(activeBranches, "Active Branch records in the Admin Locations catalog."),
            Available(activeWarehouses, "Active Warehouse records in the Admin Locations catalog."),
            Available(draftOrders, "Draft purchase orders only; drafts are not submitted or completed purchases."),
            Unavailable(
                "Enterprise low-stock coverage is unavailable: Branch and Warehouse stock use separate, unreconciled sources."
            ),
            new DashboardListMetric<DashboardLowStockLocation>(
                false,
                null,
                "Branch and Warehouse stock records cannot be reliably reconciled by location and product."
            ),
            Unavailable("No canonical inventory-movement ledger is available."),
            Unavailable("Percentage changes require a reliable movement series and comparable period baseline."),
            new DashboardListMetric<int>(false, null, "No reliable enterprise movement ledger is available."),
            new DashboardListMetric<DashboardTopSeller>(false, null, "No authoritative sales source is available."),
            activity,
            "partial",
            "Recent activity is sourced from AuditEvents. Warehouse and other module-specific logs may not be represented."
        );
    }

    private static DashboardMetric Available(long value, string note) => new(true, value, note);

    private static DashboardMetric Unavailable(string note) => new(false, null, note);

    private static string SafeCategory(string category) =>
        category is "accounts" or "access" or "catalog" or "locations" or "inventory" or "purchasing"
            ? category
            : "system";

    private static string SafeOutcome(string outcome) =>
        outcome is "succeeded" or "rejected" or "denied" ? outcome : "recorded";
}
