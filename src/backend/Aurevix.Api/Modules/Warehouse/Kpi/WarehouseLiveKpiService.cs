using System.Globalization;
using Aurevix.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse.Kpi;

public sealed class WarehouseLiveKpiService(ApplicationDbContext db, WarehouseKpiCalculationService calculator)
{
    private const string DefaultWarehouseCode = "WH_001";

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
        decimal ExcValue(
            IEnumerable<Domain.WarehouseExceptionRecord> source,
            Func<Domain.WarehouseExceptionRecord, bool> pred
        ) => source.Where(pred).Sum(e => e.Quantity * (itemPriceMap.TryGetValue(e.Sku, out var p) ? p : 0m));

        var wastedValue = ExcValue(exceptions, e =>
            e.ExceptionType.Contains("Damag", StringComparison.OrdinalIgnoreCase)
            || e.ExceptionType.Contains("Break", StringComparison.OrdinalIgnoreCase)
        );
        var expiredValue = ExcValue(exceptions, e =>
            e.ExceptionType.Contains("Expir", StringComparison.OrdinalIgnoreCase)
        );
        var handledValue = totalInventoryValue + wastedValue + expiredValue;

        var shrinkageValue = reviewedCounts
            .Where(a => a.Variance < 0)
            .Sum(a => Math.Abs(a.Variance) * (itemPriceMap.TryGetValue(a.Sku, out var p) ? p : 0m));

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

        var spacePct = totalCapacity > 0 ? Math.Round(occupiedPallets * 100m / totalCapacity, 1) : 0m;
        var daysBack = preset?.ToLowerInvariant() switch
        {
            "daily" => 1,
            "weekly" => 7,
            "quarterly" => 7,
            "yearly" => 7,
            _ => 7,
        };
        var trendAnchor = (endUtc ?? DateTimeOffset.UtcNow).UtcDateTime.Date;
        var trends = Enumerable
            .Range(0, daysBack)
            .Select(offset => trendAnchor.AddDays(-(daysBack - 1 - offset)))
            .Select(day =>
            {
                var dayStart = new DateTimeOffset(day, TimeSpan.Zero);
                var dayEnd = dayStart.AddDays(1);
                var dayReceipts = allReceipts
                    .Where(g => g.ReceivedAtUtc >= dayStart && g.ReceivedAtUtc < dayEnd)
                    .Sum(g => g.TotalReceivedQty);
                var dayDispatched = allRequests
                    .Where(r => r.Status == "Dispatched" && r.CreatedAtUtc >= dayStart && r.CreatedAtUtc < dayEnd)
                    .Sum(r => r.TotalUnits);
                var dayEx = allExceptions.Where(e => e.CreatedAtUtc >= dayStart && e.CreatedAtUtc < dayEnd).ToList();
                var dayWastage = ExcValue(dayEx, e =>
                    e.ExceptionType.Contains("Damag", StringComparison.OrdinalIgnoreCase)
                    || e.ExceptionType.Contains("Break", StringComparison.OrdinalIgnoreCase)
                );
                var dayExpired = ExcValue(dayEx, e =>
                    e.ExceptionType.Contains("Expir", StringComparison.OrdinalIgnoreCase)
                );
                var dayAdj = allAdjustments
                    .Where(a => a.Status == "Approved" && a.CreatedAtUtc >= dayStart && a.CreatedAtUtc < dayEnd)
                    .ToList();
                var dayAcc =
                    dayAdj.Count > 0
                        ? Math.Round(dayAdj.Count(a => a.Variance == 0) * 100m / dayAdj.Count, 1)
                        : (totalCounted > 0 ? Math.Round(accurateCount * 100m / totalCounted, 1) : 0m);
                var dayFulfill = eligibleOrders > 0 ? Math.Round(fulfilledOrders * 100m / eligibleOrders, 1) : 0m;
                var dayPick = totalPickedLines > 0 ? Math.Round(correctlyPickedLines * 100m / totalPickedLines, 1) : 0m;
                return new KpiTrendPointDto
                {
                    Label = day.ToString("dd MMM", CultureInfo.InvariantCulture),
                    OverallScore = spacePct,
                    TargetScore = 85m,
                    InventoryAccuracy = dayAcc,
                    OrderFulfillment = dayFulfill,
                    PickingAccuracy = dayPick,
                    Productivity = 0m,
                    ReceivedUnits = dayReceipts,
                    DispatchedUnits = dayDispatched,
                    WastageLkr = dayWastage,
                    ExpiredLkr = dayExpired,
                    SupplierOnTime = 0m,
                    SpaceUtilization = spacePct,
                };
            })
            .ToList();

        return calculator.BuildRealDashboard(warehouseId, inputs, trends, targetOverrides);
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
