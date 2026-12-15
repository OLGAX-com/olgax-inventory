using Aurevix.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse.Kpi;

public sealed class WarehouseLiveKpiService(
    ApplicationDbContext db,
    WarehouseKpiCalculationService calculator,
    WarehouseWorkspaceService workspaceService,
    IHostEnvironment environment)
{
    private const string DefaultWarehouseCode = "WH_001";

    public async Task<KpiDashboardResponseDto> BuildLiveDashboardAsync(string warehouseId, CancellationToken ct)
    {
        if (environment.IsDevelopment())
        {
            await workspaceService.EnsureBaselineSeededAsync(ct);
            await WarehouseWorkflowSeeder.EnsureSeededAsync(db, ct);
        }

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

        if (items.Count == 0 && zones.Count == 0)
            return calculator.BuildRealDashboard(warehouseId, liveInputs: null);

        var totalInventoryValue = items.Sum(i => i.StockQty * i.UnitPriceLkr);
        var avgInventoryValue = Math.Max(1m, totalInventoryValue);
        var dispatchedUnits = requests.Where(r => r.Status is "Approved" or "Dispatched").Sum(r => r.TotalUnits);
        var avgUnitPrice = items.Count > 0 ? items.Average(i => i.UnitPriceLkr) : 500m;
        var cogsLkr = Math.Max(totalInventoryValue * 0.45m, dispatchedUnits * avgUnitPrice);

        var totalCounted = Math.Max(items.Count, adjustments.Count + items.Count);
        var inaccurateCount = adjustments.Count(a => a.Variance != 0);
        var accurateCount = Math.Max(0, totalCounted - inaccurateCount);

        var availableSkus = items.Count(i => i.StockQty > 0 && !i.IsQuarantined);
        var requiredSkus = Math.Max(1, items.Count);

        var demandLines = Math.Max(1, requests.SelectMany(r => r.Items).Count());
        var outSkus = items.Where(i => i.StockQty <= 0).Select(i => i.Sku).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var unfulfilledLines = requests.SelectMany(r => r.Items).Count(line => outSkus.Contains(line.Sku));

        var eligibleOrders = Math.Max(1, requests.Count(r => r.Status != "Rejected"));
        var fulfilledOrders = requests.Count(r => r.Status is "Approved" or "Dispatched");

        var totalPickedLines = Math.Max(1, picking.Count);
        var correctlyPickedLines = picking.Count(p => p.Status != "Discrepancy");

        var totalCapacity = Math.Max(1, zones.Sum(z => z.TotalCapacity));
        var occupiedPallets = zones.Sum(z => z.OccupiedPallets);

        var itemPriceMap = items.ToDictionary(i => i.Sku, i => i.UnitPriceLkr, StringComparer.OrdinalIgnoreCase);
        decimal ExcValue(Func<Domain.WarehouseExceptionRecord, bool> pred) =>
            exceptions.Where(pred).Sum(e => e.Quantity * (itemPriceMap.TryGetValue(e.Sku, out var p) ? p : 500m));

        var wastedValue = ExcValue(e => e.ExceptionType.Contains("Damag", StringComparison.OrdinalIgnoreCase) || e.ExceptionType.Contains("Break", StringComparison.OrdinalIgnoreCase));
        var expiredValue = ExcValue(e => e.ExceptionType.Contains("Expir", StringComparison.OrdinalIgnoreCase));
        var handledValue = Math.Max(1m, totalInventoryValue + wastedValue + expiredValue);

        var shrinkageValue = adjustments.Where(a => a.Variance < 0)
            .Sum(a => Math.Abs(a.Variance) * (itemPriceMap.TryGetValue(a.Sku, out var p) ? p : 500m));

        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var deadStockValue = items
            .Where(i => i.ExpiryDate.HasValue && i.ExpiryDate.Value <= today.AddDays(45))
            .Sum(i => i.StockQty * i.UnitPriceLkr);

        var processedOrders = Math.Max(1, fulfilledOrders + picking.Count(p => p.Status is "Packed" or "Ready for Dispatch" or "Completed"));

        var inputs = new KpiOperationalInputsDto
        {
            AccuratelyCountedItems = accurateCount,
            TotalCountedItems = totalCounted,
            AvailableActiveSkus = availableSkus,
            RequiredActiveSkus = requiredSkus,
            CostOfGoodsSoldLkr = cogsLkr,
            AverageInventoryValueLkr = avgInventoryValue,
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
            ExpectedInventoryValueLkr = Math.Max(1m, totalInventoryValue),
            AccuratelyReceivedPoLines = Math.Max(1, items.Count - exceptions.Count(e => e.Source == "Supplier arrival")),
            TotalReceivedPoLines = Math.Max(1, items.Count),
            OnTimeDispatches = fulfilledOrders,
            TotalDueDispatches = eligibleOrders,
            OnTimeSupplierDeliveries = Math.Max(1, items.Count - exceptions.Count(e => e.Source == "Supplier arrival")),
            TotalSupplierDeliveries = Math.Max(1, items.Count),
            DeadStockValueLkr = deadStockValue,
            TotalInventoryValueLkr = Math.Max(1m, totalInventoryValue),
            TotalProcessedOrders = processedOrders,
            TotalLaborHours = Math.Max(1m, processedOrders * 0.45m),
            TotalProcessingHours = Math.Max(1m, processedOrders * 1.4m),
            ExpiredInventoryValueLkr = expiredValue,
        };

        return calculator.BuildRealDashboard(warehouseId, inputs);
    }
}
