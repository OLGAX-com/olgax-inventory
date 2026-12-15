using Aurevix.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse.Kpi;

public sealed class WarehouseLiveKpiService(
    ApplicationDbContext db,
    WarehouseKpiCalculationService calculator)
{
    private const string DefaultWarehouseCode = "WH_001";

    public async Task<KpiDashboardResponseDto> BuildLiveDashboardAsync(string warehouseId, CancellationToken ct)
    {
        var items = await db.WarehouseStockItems.AsNoTracking()
            .Where(x => x.WarehouseCode == DefaultWarehouseCode).ToListAsync(ct);
        var zones = await db.WarehouseZones.AsNoTracking()
            .Where(x => x.WarehouseCode == DefaultWarehouseCode).ToListAsync(ct);
        var requests = await db.WarehouseBranchRequests.AsNoTracking()
            .Include(r => r.Items)
            .Where(x => x.WarehouseCode == DefaultWarehouseCode).ToListAsync(ct);
        var picking = await db.WarehousePickingTasks.AsNoTracking()
            .Where(x => x.WarehouseCode == DefaultWarehouseCode).ToListAsync(ct);
        var adjustments = await db.WarehouseStockAdjustments.AsNoTracking()
            .Where(x => x.WarehouseCode == DefaultWarehouseCode).ToListAsync(ct);
        var exceptions = await db.WarehouseExceptionRecords.AsNoTracking()
            .Where(x => x.WarehouseCode == DefaultWarehouseCode).ToListAsync(ct);

        if (items.Count == 0 && zones.Count == 0 && requests.Count == 0 &&
            picking.Count == 0 && adjustments.Count == 0)
            return calculator.BuildRealDashboard(warehouseId, liveInputs: null);

        var totalInventoryValue = items.Sum(i => i.StockQty * i.UnitPriceLkr);
        // Financial turnover and labor/timeliness ratios require source ledgers.
        // A zero denominator makes the existing calculator return "no_data".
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

        var reviewed = picking.Where(p => p.Status is "Picked" or "Packing" or "Packed"
            or "Ready for Dispatch" or "Completed" or "Discrepancy").ToList();
        var totalPickedLines = reviewed.Count;
        var correctlyPickedLines = reviewed.Count(p => p.Status != "Discrepancy");

        var totalCapacity = zones.Sum(z => z.TotalCapacity);
        var occupiedPallets = zones.Sum(z => z.OccupiedPallets);

        var itemPriceMap = items.ToDictionary(i => i.Sku, i => i.UnitPriceLkr, StringComparer.OrdinalIgnoreCase);
        decimal ExcValue(Func<Domain.WarehouseExceptionRecord, bool> pred) =>
            exceptions.Where(pred).Sum(e => e.Quantity * (itemPriceMap.TryGetValue(e.Sku, out var p) ? p : 0m));

        var wastedValue = ExcValue(e => e.ExceptionType.Contains("Damag", StringComparison.OrdinalIgnoreCase) || e.ExceptionType.Contains("Break", StringComparison.OrdinalIgnoreCase));
        var expiredValue = ExcValue(e => e.ExceptionType.Contains("Expir", StringComparison.OrdinalIgnoreCase));
        var handledValue = totalInventoryValue + wastedValue + expiredValue;

        var shrinkageValue = reviewedCounts.Where(a => a.Variance < 0)
            .Sum(a => Math.Abs(a.Variance) * (itemPriceMap.TryGetValue(a.Sku, out var p) ? p : 0m));

        // Expiry dates cannot establish 90 days without a stock movement.
        // Keep the dead-stock denominator unset until a movement ledger exists.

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
            OccupiedCapacityUnits = occupiedPallets,
            TotalUsableCapacityUnits = totalCapacity,
            WastedInventoryValueLkr = wastedValue,
            TotalHandledInventoryValueLkr = handledValue,
            UnexplainedLossValueLkr = shrinkageValue,
            ExpectedInventoryValueLkr = totalInventoryValue,
            ExpiredInventoryValueLkr = expiredValue,
        };

        return calculator.BuildRealDashboard(warehouseId, inputs);
    }
}
