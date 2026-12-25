using System.Globalization;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse.Kpi;

public sealed class WarehouseLiveKpiService(ApplicationDbContext db, WarehouseKpiCalculationService calculator)
{
    private const string DefaultWarehouseCode = WarehouseCodes.Central;
    private const decimal TargetScore = 85m;

    public async Task<KpiDashboardResponseDto> BuildLiveDashboardAsync(
        string warehouseId,
        CancellationToken ct,
        string? preset = null,
        DateOnly? fromDate = null,
        DateOnly? toDate = null
    )
    {
        var (startUtc, endUtc) = ResolveDateWindow(preset, fromDate, toDate);

        var items = await db
            .WarehouseStockItems.AsNoTracking()
            .Where(x => x.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct);
        var zones = await db
            .WarehouseZones.AsNoTracking()
            .Where(x => x.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct);
        var allRequests = await db
            .WarehouseBranchRequests.AsNoTracking()
            .Include(r => r.Items)
            .Where(x => x.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct);
        var allPicking = await db
            .WarehousePickingTasks.AsNoTracking()
            .Where(x => x.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct);
        var allAdjustments = await db
            .WarehouseStockAdjustments.AsNoTracking()
            .Where(x => x.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct);
        var allExceptions = await db
            .WarehouseExceptionRecords.AsNoTracking()
            .Where(x => x.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct);
        var allReceipts = await db
            .WarehouseGoodsReceipts.AsNoTracking()
            .Include(g => g.Lines)
            .Where(x => x.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct);
        var approvedRevisions = await db
            .WarehouseKpiRevisionRequests.AsNoTracking()
            .Where(k => k.WarehouseCode == DefaultWarehouseCode && k.Status == "Approved")
            .OrderBy(k => k.CreatedAtUtc)
            .ToListAsync(ct);
        var targetOverrides = new Dictionary<string, decimal>(StringComparer.OrdinalIgnoreCase);
        foreach (var rev in approvedRevisions)
            targetOverrides[rev.KpiCode] = rev.RequestedTarget;

        bool InWindow(DateTimeOffset ts) =>
            (!startUtc.HasValue || ts >= startUtc.Value) && (!endUtc.HasValue || ts <= endUtc.Value);

        var requests = allRequests.Where(r => InWindow(r.CreatedAtUtc)).ToList();
        var picking = allPicking.Where(p => InWindow(p.UpdatedAtUtc)).ToList();
        var adjustments = allAdjustments.Where(a => InWindow(a.CreatedAtUtc)).ToList();
        var exceptions = allExceptions.Where(e => InWindow(e.CreatedAtUtc)).ToList();
        var receipts = allReceipts.Where(g => InWindow(g.ReceivedAtUtc)).ToList();

        if (
            items.Count == 0
            && zones.Count == 0
            && allRequests.Count == 0
            && allPicking.Count == 0
            && allAdjustments.Count == 0
        )
            return calculator.BuildRealDashboard(
                warehouseId,
                liveInputs: null,
                approvedTargetOverrides: targetOverrides
            );

        var totalInventoryValue = items.Sum(i => i.StockQty * i.UnitPriceLkr);
        var reviewedCounts = adjustments.Where(a => a.Status == "Approved").ToList();
        var totalCounted = reviewedCounts.Count;
        var accurateCount = reviewedCounts.Count(a => a.Variance == 0);

        var availableSkus = items.Count(i => i.StockQty > 0 && !i.IsQuarantined);
        var requiredSkus = items.Count;

        var demandLines = requests.SelectMany(r => r.Items).Count();
        var outSkus = items.Where(i => i.StockQty <= 0).Select(i => i.Sku).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var unfulfilledLines = requests.SelectMany(r => r.Items).Count(line => outSkus.Contains(line.Sku));

        var eligibleOrders = requests.Count(r => r.Status != "Rejected");
        var fulfilledOrders = requests.Count(r => r.Status == "Dispatched");

        var reviewed = picking
            .Where(p =>
                p.Status is "Picked" or "Packing" or "Packed" or "Ready for Dispatch" or "Completed" or "Discrepancy"
            )
            .ToList();
        var totalPickedLines = reviewed.Count;
        var correctlyPickedLines = reviewed.Count(p => p.Status != "Discrepancy");

        var receiptLines = receipts.SelectMany(g => g.Lines).ToList();
        var totalReceivedPoLines = receiptLines.Count;
        var accuratelyReceivedPoLines = receiptLines.Count(l => l.OrderedQty == 0 || l.ReceivedQty >= l.OrderedQty);

        var totalCapacity = zones.Sum(z => z.TotalCapacity);
        var occupiedPallets = zones.Sum(z => z.OccupiedPallets);

        var itemPriceMap = items.ToDictionary(i => i.Sku, i => i.UnitPriceLkr, StringComparer.OrdinalIgnoreCase);
        var wastedValue = ExceptionValue(exceptions.Where(IsDamage), itemPriceMap);
        var expiredValue = ExceptionValue(exceptions.Where(IsExpiry), itemPriceMap);
        var handledValue = totalInventoryValue + wastedValue + expiredValue;

        var shrinkageValue = reviewedCounts
            .Where(a => a.Variance < 0)
            .Sum(a => Math.Abs(a.Variance) * itemPriceMap.GetValueOrDefault(a.Sku));

        var inputs = new KpiOperationalInputsDto
        {
            AccuratelyCountedItems = accurateCount,
            TotalCountedItems = totalCounted,
            AvailableActiveSkus = availableSkus,
            RequiredActiveSkus = requiredSkus,
            UnfulfilledDemandLines = unfulfilledLines,
            TotalDemandLines = demandLines,
            FullyFulfilledOrders = fulfilledOrders,
            TotalEligibleOrders = eligibleOrders,
            CorrectlyPickedLines = correctlyPickedLines,
            TotalPickedLines = totalPickedLines,
            AccuratelyReceivedPoLines = accuratelyReceivedPoLines,
            TotalReceivedPoLines = totalReceivedPoLines,
            OccupiedCapacityUnits = occupiedPallets,
            TotalUsableCapacityUnits = totalCapacity,
            WastedInventoryValueLkr = wastedValue,
            TotalHandledInventoryValueLkr = handledValue,
            UnexplainedLossValueLkr = shrinkageValue,
            ExpectedInventoryValueLkr = totalInventoryValue,
            ExpiredInventoryValueLkr = expiredValue,
        };

        // Only received units, dispatched units, losses and counts are known per day.
        // The other values use the result of the whole period.
        var spacePercent = Percent(occupiedPallets, totalCapacity);
        var trends = TrendDays(preset, endUtc)
            .Select(day =>
            {
                bool OnDay(DateTimeOffset time) => time.UtcDateTime.Date == day;
                var counts = allAdjustments.Where(a => a.Status == "Approved" && OnDay(a.CreatedAtUtc)).ToList();
                var dayExceptions = allExceptions.Where(e => OnDay(e.CreatedAtUtc)).ToList();
                return new KpiTrendPointDto
                {
                    Label = day.ToString("dd MMM", CultureInfo.InvariantCulture),
                    OverallScore = spacePercent,
                    TargetScore = TargetScore,
                    InventoryAccuracy =
                        counts.Count > 0
                            ? Percent(counts.Count(a => a.Variance == 0), counts.Count)
                            : Percent(accurateCount, totalCounted),
                    OrderFulfillment = Percent(fulfilledOrders, eligibleOrders),
                    PickingAccuracy = Percent(correctlyPickedLines, totalPickedLines),
                    Productivity = 0m,
                    ReceivedUnits = allReceipts.Where(g => OnDay(g.ReceivedAtUtc)).Sum(g => g.TotalReceivedQty),
                    DispatchedUnits = allRequests
                        .Where(r => r.Status == "Dispatched" && OnDay(r.CreatedAtUtc))
                        .Sum(r => r.TotalUnits),
                    WastageLkr = ExceptionValue(dayExceptions.Where(IsDamage), itemPriceMap),
                    ExpiredLkr = ExceptionValue(dayExceptions.Where(IsExpiry), itemPriceMap),
                    SupplierOnTime = 0m,
                    SpaceUtilization = spacePercent,
                };
            })
            .ToList();

        return calculator.BuildRealDashboard(warehouseId, inputs, trends, targetOverrides);
    }

    private static bool IsDamage(WarehouseExceptionRecord record) =>
        record.ExceptionType.Contains("Damag", StringComparison.OrdinalIgnoreCase)
        || record.ExceptionType.Contains("Break", StringComparison.OrdinalIgnoreCase);

    private static bool IsExpiry(WarehouseExceptionRecord record) =>
        record.ExceptionType.Contains("Expir", StringComparison.OrdinalIgnoreCase);

    private static decimal ExceptionValue(
        IEnumerable<WarehouseExceptionRecord> records,
        IReadOnlyDictionary<string, decimal> priceBySku
    ) => records.Sum(record => record.Quantity * priceBySku.GetValueOrDefault(record.Sku));

    private static decimal Percent(decimal part, decimal whole) => whole > 0 ? Math.Round(part * 100m / whole, 1) : 0m;

    /// <summary>One day for the daily view, otherwise the last seven days of the period.</summary>
    private static IEnumerable<DateTime> TrendDays(string? preset, DateTimeOffset? endUtc)
    {
        var count = string.Equals(preset, "daily", StringComparison.OrdinalIgnoreCase) ? 1 : 7;
        var lastDay = (endUtc ?? DateTimeOffset.UtcNow).UtcDateTime.Date;
        return Enumerable.Range(0, count).Select(index => lastDay.AddDays(index - count + 1));
    }

    private static (DateTimeOffset? StartUtc, DateTimeOffset? EndUtc) ResolveDateWindow(
        string? preset,
        DateOnly? fromDate,
        DateOnly? toDate
    )
    {
        var now = DateTimeOffset.UtcNow;
        var normalized = preset?.Trim().ToLowerInvariant();
        if (normalized == "custom" || fromDate.HasValue || toDate.HasValue)
        {
            DateTimeOffset? start = fromDate.HasValue
                ? new DateTimeOffset(fromDate.Value.ToDateTime(TimeOnly.MinValue), TimeSpan.Zero)
                : null;
            DateTimeOffset? end = toDate.HasValue
                ? new DateTimeOffset(toDate.Value.ToDateTime(TimeOnly.MaxValue), TimeSpan.Zero)
                : null;
            return (start, end);
        }

        return normalized switch
        {
            "daily" => (now.AddDays(-1), now),
            "weekly" => (now.AddDays(-7), now),
            "monthly" => (now.AddDays(-30), now),
            "quarterly" => (now.AddDays(-90), now),
            "yearly" => (now.AddDays(-365), now),
            _ => (null, null),
        };
    }
}
