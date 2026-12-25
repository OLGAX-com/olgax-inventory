namespace Aurevix.Api.Modules.Admin.Dashboard;

public sealed record DashboardMetric(bool Available, long? Value, string? Note);

public sealed record DashboardListMetric<T>(bool Available, IReadOnlyList<T>? Value, string? Note, long? Scale = null);

public sealed record DashboardActivity(Guid Id, string Title, string Category, string Outcome, DateTime OccurredAtUtc);

public sealed record AdminDashboardResponse(
    DateTime GeneratedAtUtc,
    DashboardMetric TotalProducts,
    DashboardMetric ActiveUsers,
    DashboardMetric ActiveBranches,
    DashboardMetric ActiveWarehouses,
    DashboardMetric PendingPurchaseOrders,
    DashboardMetric LowStockItems,
    DashboardListMetric<DashboardLowStockLocation> LowStockByLocation,
    DashboardMetric TodayMovements,
    DashboardMetric StockFlowChangePercent,
    DashboardListMetric<int> MovementSamples,
    DashboardListMetric<DashboardTopSeller> TopSellers,
    IReadOnlyList<DashboardActivity> RecentActivity,
    string RecentActivityCoverage,
    string RecentActivityNote
);

public sealed record DashboardTopSeller(string Name, string Sku, decimal Percentage);

public sealed record DashboardLowStockLocation(string Location, long Items);
