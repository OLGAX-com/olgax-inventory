using Aurevix.Api.Modules.Warehouse.Contracts;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse;

public sealed partial class WarehouseWorkflowService
{
    public async Task<WarehouseReportsDto> GetReportsAsync(
        string? period,
        string? reportType,
        string? category,
        CancellationToken ct
    )
    {
        var normalizedPeriod = string.IsNullOrWhiteSpace(period) ? "Last 30 days" : period.Trim();
        var normalizedType = string.IsNullOrWhiteSpace(reportType) ? "All report types" : reportType.Trim();
        var normalizedCategory = string.IsNullOrWhiteSpace(category) ? "All categories" : category.Trim();

        var itemsQuery = db
            .WarehouseStockItems.AsNoTracking()
            .Include(i => i.Zone)
            .Where(i => i.WarehouseCode == DefaultWarehouseCode);

        var allItems = await itemsQuery.ToListAsync(ct);
        var filteredItems =
            normalizedCategory == "All categories"
                ? allItems
                : allItems
                    .Where(i =>
                        string.Equals(i.Category, normalizedCategory, StringComparison.OrdinalIgnoreCase)
                        || string.Equals(i.Zone.Category, normalizedCategory, StringComparison.OrdinalIgnoreCase)
                    )
                    .ToList();

        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var totalUnits = filteredItems.Sum(i => i.StockQty);
        var inventoryValueLkr = Math.Round(filteredItems.Sum(i => i.StockQty * i.UnitPriceLkr), 2);
        var lowStockItems = filteredItems.Where(i => i.StockQty <= i.ReorderLevel).ToList();
        var urgentLowStockCount = lowStockItems.Count(i =>
            i.StockQty == 0 || i.StockQty <= Math.Max(1, i.ReorderLevel / 2)
        );
        var expiredItems = filteredItems.Where(i => i.ExpiryDate.HasValue && i.ExpiryDate.Value <= today).ToList();
        var expiredUnits = expiredItems.Sum(i => i.StockQty);

        var openExceptions = (
            await db
                .WarehouseExceptionRecords.AsNoTracking()
                .Where(e => e.WarehouseCode == DefaultWarehouseCode && e.ManagerStatus != "Resolved")
                .ToListAsync(ct)
        );
        var scopedSkus = filteredItems.Select(i => i.Sku).ToHashSet(StringComparer.OrdinalIgnoreCase);
        bool Matches(string sku) => normalizedCategory == "All categories" || scopedSkus.Contains(sku);
        var days = normalizedPeriod switch
        {
            "Last 7 days" => 7,
            "Last 10 days" => 10,
            "Last 30 days" => 30,
            _ => throw new WarehouseValidationException("period", "Choose a supported reporting period."),
        };
        var firstDay = DateTimeOffset.UtcNow.Date.AddDays(1 - days);
        var exceptionExposureLkr = Math.Round(
            openExceptions.Sum(e =>
            {
                var matched = filteredItems.FirstOrDefault(i =>
                    string.Equals(i.Sku, e.Sku, StringComparison.OrdinalIgnoreCase)
                );
                return e.Quantity * (matched?.UnitPriceLkr ?? 0m);
            }),
            2
        );

        var requests = (
            await db
                .WarehouseBranchRequests.AsNoTracking()
                .Include(r => r.Items)
                .Where(r => r.WarehouseCode == DefaultWarehouseCode)
                .ToListAsync(ct)
        )
            .Where(r => r.CreatedAtUtc.UtcDateTime >= firstDay && r.Items.Any(line => Matches(line.Sku)))
            .ToList();
        var eligibleReqs = requests.Count(r => r.Status != "Rejected");
        var fulfilledReqs = requests.Count(r => r.Status == "Dispatched");
        var branchFulfillmentPct = eligibleReqs > 0 ? Math.Round(fulfilledReqs * 100m / eligibleReqs, 1) : 0m;

        var receipts = (
            await db
                .WarehouseGoodsReceipts.AsNoTracking()
                .Include(g => g.Lines)
                .Where(g => g.WarehouseCode == DefaultWarehouseCode)
                .ToListAsync(ct)
        )
            .Where(g => g.ReceivedAtUtc.UtcDateTime >= firstDay)
            .ToList();
        int Received(WarehouseGoodsReceipt item) =>
            normalizedCategory == "All categories"
                ? item.TotalReceivedQty
                : item.Lines.Where(l => Matches(l.Sku)).Sum(l => l.ReceivedQty);
        int Issued(WarehouseBranchRequest item) => item.Items.Where(l => Matches(l.Sku)).Sum(l => l.Quantity);
        var totalReceived = receipts.Sum(Received);
        var totalDispatched = requests.Where(r => r.Status is "Dispatched" or "Approved").Sum(Issued);
        var stockMovementDeltaPct =
            totalUnits > 0 ? Math.Round((totalReceived - totalDispatched) * 100m / Math.Max(1, totalUnits), 1) : 0m;

        var categoryGroups = filteredItems
            .GroupBy(i => string.IsNullOrWhiteSpace(i.Zone.Category) ? "General" : i.Zone.Category)
            .Select(g => new { Label = g.Key, Units = g.Sum(x => x.StockQty) })
            .OrderByDescending(g => g.Units)
            .ToList();
        var catSum = Math.Max(1, categoryGroups.Sum(c => c.Units));
        string[] palette = ["#2563eb", "#0d9488", "#d97706", "#94a3b8", "#7c3aed"];
        var categoryBreakdown = categoryGroups
            .Take(5)
            .Select(
                (g, i) =>
                    new WarehouseReportCategoryDto(
                        g.Label,
                        g.Units,
                        (int)Math.Round(g.Units * 100.0 / catSum),
                        palette[i % palette.Length]
                    )
            )
            .ToList();

        var movementSeries = new List<WarehouseReportDayDto>(days);
        for (int offset = days - 1; offset >= 0; offset--)
        {
            var day = DateTimeOffset.UtcNow.Date.AddDays(-offset);
            var recForDay = receipts.Where(r => r.ReceivedAtUtc.UtcDateTime.Date == day).Sum(Received);
            var dispForDay = requests
                .Where(r => r.CreatedAtUtc.UtcDateTime.Date == day && r.Status is "Approved" or "Dispatched")
                .Sum(Issued);
            movementSeries.Add(new WarehouseReportDayDto(day.ToString("dd MMM"), recForDay, dispForDay));
        }

        var nowLabel = DateTimeOffset.UtcNow.ToLocalTime().ToString("dd MMM, HH:mm");
        var snapshots = new List<WarehouseReportSnapshotDto>
        {
            new("Central warehouse inventory summary", normalizedPeriod, "Stock level", nowLabel, "Ready"),
            new("Inbound & branch dispatch analysis", normalizedPeriod, "Movement", nowLabel, "Ready"),
            new("Exceptions & expiry report", normalizedPeriod, "Exceptions", nowLabel, "Ready"),
            new("Low-stock replenishment alerts", normalizedPeriod, "Alerts", nowLabel, "Ready"),
        };

        return new WarehouseReportsDto(
            normalizedPeriod,
            normalizedType,
            normalizedCategory,
            totalUnits,
            inventoryValueLkr,
            lowStockItems.Count,
            urgentLowStockCount,
            expiredUnits,
            expiredItems.Count,
            branchFulfillmentPct,
            stockMovementDeltaPct,
            exceptionExposureLkr,
            movementSeries,
            categoryBreakdown,
            snapshots.Where(item => normalizedType == "All report types" || item.Type == normalizedType).ToList()
        );
    }
}
