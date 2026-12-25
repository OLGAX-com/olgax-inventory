using System.Collections.Concurrent;

namespace Aurevix.Api.Modules.Warehouse.Kpi;

/// <summary>
/// Implements exact Warehouse KPI formulas, bidirectional target status evaluation,
/// weighted overall warehouse scoring, threshold configuration, and honest missing-source reporting.
/// </summary>
public sealed class WarehouseKpiCalculationService
{
    private readonly ConcurrentDictionary<string, KpiDefinitionDto> _definitions = new(
        StringComparer.OrdinalIgnoreCase
    );

    public static readonly IReadOnlyList<string> RequiredDomainSources = new[]
    {
        "Warehouse Inventory & Cycle Count Ledger",
        "Purchase Order & Goods Receiving Records",
        "Branch Replenishment & Order Picking Logs",
        "Dispatch & Supplier Delivery Tracking",
        "Warehouse Capacity, Wastage & Expiry Ledger",
    };

    public WarehouseKpiCalculationService()
    {
        foreach (var def in CreateDefaultDefinitions())
        {
            _definitions[def.Id] = def;
        }
    }

    public IReadOnlyList<KpiDefinitionDto> GetDefinitions(string warehouseId = "ALL")
    {
        return _definitions
            .Values.Where(d =>
                string.Equals(warehouseId, "ALL", StringComparison.OrdinalIgnoreCase)
                || string.Equals(d.WarehouseId, warehouseId, StringComparison.OrdinalIgnoreCase)
            )
            .OrderBy(d => d.Id, StringComparer.Ordinal)
            .ToList();
    }

    public KpiDefinitionDto UpsertDefinition(KpiUpsertRequest request)
    {
        var nowStamp = DateTimeOffset.UtcNow.ToString("yyyy-MM-dd HH:mm 'UTC'");
        var id = string.IsNullOrWhiteSpace(request.Id) ? $"kpi-custom-{Guid.NewGuid():N}"[..17] : request.Id.Trim();

        _definitions.TryGetValue(id, out var existing);

        var updated = new KpiDefinitionDto
        {
            Id = id,
            Code = request.Code.Trim(),
            Name = request.Name.Trim(),
            Description = request.Description.Trim(),
            Category = request.Category.Trim(),
            Unit = request.Unit.Trim(),
            Direction = request.Direction == "lower_is_better" ? "lower_is_better" : "higher_is_better",
            FormulaText = request.FormulaText.Trim(),
            TargetValue = request.TargetValue,
            PreviousValue = existing?.PreviousValue,
            Thresholds = new KpiThresholdsDto { Good = request.GoodThreshold, Warning = request.WarningThreshold },
            Weight = Math.Clamp(request.Weight, 1, 100),
            WarehouseId = request.WarehouseId.Trim(),
            Active = request.Active,
            StaffRelevant = request.StaffRelevant,
            LastUpdated = nowStamp,
        };

        _definitions[id] = updated;
        return updated;
    }

    public KpiDefinitionDto? SetDefinitionActive(string id, bool active)
    {
        if (!_definitions.TryGetValue(id, out var existing))
        {
            return null;
        }

        var updated = existing with
        {
            Active = active,
            LastUpdated = DateTimeOffset.UtcNow.ToString("yyyy-MM-dd HH:mm 'UTC'"),
        };
        _definitions[id] = updated;
        return updated;
    }

    public static decimal? SafeDivide(decimal numerator, decimal denominator)
    {
        if (denominator <= 0m)
            return null;
        return Math.Round(numerator / denominator, 4, MidpointRounding.AwayFromZero);
    }

    public static decimal? CalculateRawValue(string code, KpiOperationalInputsDto inputs)
    {
        decimal? Pct(decimal num, decimal den)
        {
            var ratio = SafeDivide(num, den);
            return ratio.HasValue ? Math.Round(ratio.Value * 100m, 2, MidpointRounding.AwayFromZero) : null;
        }

        decimal? Ratio2(decimal num, decimal den)
        {
            var ratio = SafeDivide(num, den);
            return ratio.HasValue ? Math.Round(ratio.Value, 2, MidpointRounding.AwayFromZero) : null;
        }

        return code switch
        {
            "inventory_accuracy" => Pct(inputs.AccuratelyCountedItems, inputs.TotalCountedItems),
            "stock_availability" => Pct(inputs.AvailableActiveSkus, inputs.RequiredActiveSkus),
            "inventory_turnover" => Ratio2(inputs.CostOfGoodsSoldLkr, inputs.AverageInventoryValueLkr),
            "stockout_rate" => Pct(inputs.UnfulfilledDemandLines, inputs.TotalDemandLines),
            "order_fulfillment" => Pct(inputs.FullyFulfilledOrders, inputs.TotalEligibleOrders),
            "picking_accuracy" => Pct(inputs.CorrectlyPickedLines, inputs.TotalPickedLines),
            "space_utilization" => Pct(inputs.OccupiedCapacityUnits, inputs.TotalUsableCapacityUnits),
            "wastage_rate" => Pct(inputs.WastedInventoryValueLkr, inputs.TotalHandledInventoryValueLkr),
            "shrinkage_rate" => Pct(inputs.UnexplainedLossValueLkr, inputs.ExpectedInventoryValueLkr),
            "receiving_accuracy" => Pct(inputs.AccuratelyReceivedPoLines, inputs.TotalReceivedPoLines),
            "ontime_dispatch" => Pct(inputs.OnTimeDispatches, inputs.TotalDueDispatches),
            "supplier_ontime" => Pct(inputs.OnTimeSupplierDeliveries, inputs.TotalSupplierDeliveries),
            "dead_stock" => Pct(inputs.DeadStockValueLkr, inputs.TotalInventoryValueLkr),
            "warehouse_productivity" => Ratio2(inputs.TotalProcessedOrders, inputs.TotalLaborHours),
            "order_processing_time" => Ratio2(inputs.TotalProcessingHours, inputs.TotalProcessedOrders),
            "expiry_rate" => Pct(inputs.ExpiredInventoryValueLkr, inputs.TotalHandledInventoryValueLkr),
            _ => null,
        };
    }

    public static string EvaluateStatus(decimal? value, KpiDefinitionDto def)
    {
        if (!value.HasValue)
            return "no_data";

        if (def.Direction == "higher_is_better")
        {
            if (value.Value >= def.TargetValue)
                return "target_achieved";
            if (value.Value >= def.Thresholds.Good)
                return "good";
            if (value.Value >= def.Thresholds.Warning)
                return "needs_improvement";
            return "critical";
        }

        // lower_is_better
        if (value.Value <= def.TargetValue)
            return "target_achieved";
        if (value.Value <= def.Thresholds.Good)
            return "good";
        if (value.Value <= def.Thresholds.Warning)
            return "needs_improvement";
        return "critical";
    }

    public static string MapStatusLabel(string status) =>
        status switch
        {
            "target_achieved" => "Target Achieved",
            "good" => "Good",
            "needs_improvement" => "Needs Improvement",
            "critical" => "Critical",
            _ => "No Data",
        };

    public static decimal? ComputeAchievementPct(decimal? currentValue, KpiDefinitionDto def)
    {
        if (!currentValue.HasValue)
            return null;

        if (def.Direction == "higher_is_better")
        {
            if (def.TargetValue <= 0m)
                return null;
            return Math.Round(Math.Clamp((currentValue.Value / def.TargetValue) * 100m, 0m, 120m), 1);
        }

        // lower_is_better: hitting <= target earns >= 100%
        if (currentValue.Value <= 0m)
            return 100m;
        if (def.TargetValue <= 0m)
            return 0m;
        return Math.Round(Math.Clamp((def.TargetValue / currentValue.Value) * 100m, 0m, 120m), 1);
    }

    public KpiComputedMetricDto ComputeMetric(KpiDefinitionDto def, KpiOperationalInputsDto? inputs)
    {
        var raw = inputs is null ? null : CalculateRawValue(def.Code, inputs);
        var status = EvaluateStatus(raw, def);
        var achievement = ComputeAchievementPct(raw, def);

        decimal? delta = null;
        bool? deltaImproved = null;
        if (raw.HasValue && def.PreviousValue.HasValue)
        {
            delta = Math.Round(raw.Value - def.PreviousValue.Value, 2);
            deltaImproved = def.Direction == "higher_is_better" ? delta.Value >= 0m : delta.Value <= 0m;
        }

        return new KpiComputedMetricDto
        {
            Definition = def,
            CurrentValue = raw,
            AchievementPct = achievement,
            DeltaValue = delta,
            DeltaImproved = deltaImproved,
            Status = status,
            StatusLabel = MapStatusLabel(status),
            MissingReason = raw.HasValue ? null : "Operational warehouse ledger source tables are not yet populated.",
        };
    }

    public static decimal? ComputeOverallScore(IReadOnlyList<KpiComputedMetricDto> metrics)
    {
        decimal weightedSum = 0m;
        decimal totalWeight = 0m;

        foreach (var m in metrics)
        {
            if (!m.Definition.Active || !m.AchievementPct.HasValue || m.Definition.Weight <= 0)
            {
                continue;
            }
            weightedSum += Math.Min(100m, m.AchievementPct.Value) * m.Definition.Weight;
            totalWeight += m.Definition.Weight;
        }

        if (totalWeight <= 0m)
            return null;
        return Math.Round(weightedSum / totalWeight, 1, MidpointRounding.AwayFromZero);
    }

    public KpiDashboardResponseDto BuildRealDashboard(
        string warehouseId,
        KpiOperationalInputsDto? liveInputs = null,
        IReadOnlyList<KpiTrendPointDto>? trends = null,
        IReadOnlyDictionary<string, decimal>? approvedTargetOverrides = null
    )
    {
        var defs = GetDefinitions(warehouseId)
            .Select(d =>
                approvedTargetOverrides != null && approvedTargetOverrides.TryGetValue(d.Code, out var nextTarget)
                    ? d with
                    {
                        TargetValue = nextTarget,
                    }
                    : d
            )
            .ToList();
        var metrics = defs.Select(d => ComputeMetric(d, liveInputs)).ToList();
        var overall = ComputeOverallScore(metrics);
        var hasSources = liveInputs is not null;
        var alerts = hasSources ? BuildLiveAlerts(metrics) : Array.Empty<KpiAlertDto>();

        return new KpiDashboardResponseDto
        {
            Mode = "real",
            DataSourceAvailable = hasSources,
            MissingSources = hasSources ? Array.Empty<string>() : RequiredDomainSources,
            WarehouseName = warehouseId == "WH_002" ? "Central Cold-Chain Wing (WH_002)" : "Central Warehouse (WH_001)",
            WarehouseId = warehouseId,
            GeneratedAt = DateTimeOffset.UtcNow.ToString("yyyy-MM-dd HH:mm 'UTC'"),
            Metrics = metrics,
            OverallScore = overall,
            Alerts = alerts,
            Trends = trends ?? Array.Empty<KpiTrendPointDto>(),
        };
    }

    private static IReadOnlyList<KpiAlertDto> BuildLiveAlerts(IReadOnlyList<KpiComputedMetricDto> metrics)
    {
        var now = DateTimeOffset.UtcNow.ToString("dd MMM, HH:mm 'UTC'");
        return metrics
            .Where(m => m.Definition.Active && m.CurrentValue.HasValue && m.Status is "critical" or "needs_improvement")
            .Select(m =>
            {
                var targetPage = m.Definition.Code switch
                {
                    "wastage_rate" or "shrinkage_rate" or "expiry_rate" => "exceptions",
                    "space_utilization" or "dead_stock" => "locations",
                    "order_fulfillment" or "picking_accuracy" or "ontime_dispatch" => "requests",
                    _ => "inventory",
                };
                return new KpiAlertDto
                {
                    Id = $"alert-{m.Definition.Code}",
                    KpiCode = m.Definition.Code,
                    Title = $"{m.Definition.Name} {m.StatusLabel}",
                    Detail =
                        $"Current {m.CurrentValue}{m.Definition.Unit} vs target {m.Definition.TargetValue}{m.Definition.Unit}.",
                    Severity = m.Status == "critical" ? "critical" : "warning",
                    TriggeredAt = now,
                    TargetPage = targetPage,
                    Acknowledged = false,
                };
            })
            .ToList();
    }

    private static IEnumerable<KpiDefinitionDto> CreateDefaultDefinitions()
    {
        const string updated = "Baseline Config";
        KpiDefinitionDto Make(
            string id,
            string code,
            string name,
            string desc,
            string category,
            string unit,
            string dir,
            string formula,
            decimal target,
            decimal good,
            decimal warn,
            int weight,
            bool staff
        ) =>
            new()
            {
                Id = id,
                Code = code,
                Name = name,
                Description = desc,
                Category = category,
                Unit = unit,
                Direction = dir,
                FormulaText = formula,
                TargetValue = target,
                PreviousValue = null,
                Thresholds = new KpiThresholdsDto { Good = good, Warning = warn },
                Weight = weight,
                WarehouseId = "WH_001",
                Active = true,
                StaffRelevant = staff,
                LastUpdated = updated,
            };

        return new[]
        {
            Make(
                "kpi-01",
                "inventory_accuracy",
                "Inventory Accuracy",
                "Physical cycle-count accuracy compared to system stock balances.",
                "Accuracy",
                "%",
                "higher_is_better",
                "(Accurately Counted Items / Total Counted Items) × 100",
                99.0m,
                96.5m,
                93.0m,
                10,
                true
            ),
            Make(
                "kpi-02",
                "stock_availability",
                "Stock Availability",
                "Percentage of required active SKUs available for branch replenishment.",
                "Availability",
                "%",
                "higher_is_better",
                "(Available Active SKUs / Required Active SKUs) × 100",
                97.5m,
                94.0m,
                89.0m,
                9,
                false
            ),
            Make(
                "kpi-03",
                "inventory_turnover",
                "Inventory Turnover Rate",
                "Rate at which supermarket warehouse stock is sold/issued and replaced.",
                "Availability",
                "x",
                "higher_is_better",
                "Cost of Goods Sold (LKR) / Average Inventory Value (LKR)",
                6.5m,
                5.2m,
                4.0m,
                6,
                false
            ),
            Make(
                "kpi-04",
                "stockout_rate",
                "Stockout Rate",
                "Percentage of branch demand lines blocked by unavailable stock.",
                "Availability",
                "%",
                "lower_is_better",
                "(Unfulfilled Demand Lines Due to Stockouts / Total Demand Lines) × 100",
                1.5m,
                3.0m,
                5.5m,
                8,
                false
            ),
            Make(
                "kpi-05",
                "order_fulfillment",
                "Order Fulfillment Rate",
                "Percentage of eligible branch & supermarket orders fulfilled completely.",
                "Fulfillment",
                "%",
                "higher_is_better",
                "(Fully Fulfilled Orders / Total Eligible Orders) × 100",
                96.0m,
                91.5m,
                85.0m,
                9,
                true
            ),
            Make(
                "kpi-06",
                "picking_accuracy",
                "Order Picking Accuracy",
                "Accuracy of picked order lines verified against pick-ticket requirements.",
                "Accuracy",
                "%",
                "higher_is_better",
                "(Correctly Picked Order Lines / Total Picked Order Lines) × 100",
                99.2m,
                97.0m,
                94.0m,
                8,
                true
            ),
            Make(
                "kpi-07",
                "space_utilization",
                "Warehouse Space Utilization",
                "Percentage of usable bin/pallet storage capacity currently occupied.",
                "Operations",
                "%",
                "higher_is_better",
                "(Occupied Storage Capacity / Total Usable Storage Capacity) × 100",
                85.0m,
                75.0m,
                60.0m,
                6,
                true
            ),
            Make(
                "kpi-08",
                "wastage_rate",
                "Inventory Wastage Rate",
                "Percentage of handled warehouse stock lost to damage or spoilage.",
                "Cost & Loss",
                "%",
                "lower_is_better",
                "(Wasted Inventory Value / Total Handled Inventory Value) × 100",
                1.0m,
                1.8m,
                3.0m,
                7,
                true
            ),
            Make(
                "kpi-09",
                "shrinkage_rate",
                "Stock Shrinkage Rate",
                "Unexplained inventory loss caused by discrepancies, pilferage, or write-offs.",
                "Cost & Loss",
                "%",
                "lower_is_better",
                "(Unexplained Inventory Loss Value / Expected Inventory Value) × 100",
                0.5m,
                1.0m,
                2.0m,
                7,
                false
            ),
            Make(
                "kpi-10",
                "receiving_accuracy",
                "Receiving Accuracy",
                "Accuracy of supplier goods received against approved Purchase Orders.",
                "Accuracy",
                "%",
                "higher_is_better",
                "(Accurately Received PO Lines / Total Received PO Lines) × 100",
                98.5m,
                95.5m,
                91.0m,
                6,
                true
            ),
            Make(
                "kpi-11",
                "ontime_dispatch",
                "On-Time Dispatch Rate",
                "Percentage of branch replenishment dispatches leaving on schedule.",
                "Fulfillment",
                "%",
                "higher_is_better",
                "(On-Time Dispatches / Total Due Dispatches) × 100",
                95.0m,
                90.0m,
                84.0m,
                7,
                true
            ),
            Make(
                "kpi-12",
                "supplier_ontime",
                "Supplier On-Time Delivery Rate",
                "Percentage of supplier inbound deliveries arriving on schedule.",
                "Fulfillment",
                "%",
                "higher_is_better",
                "(On-Time Supplier Deliveries / Total Supplier Deliveries) × 100",
                92.0m,
                86.0m,
                78.0m,
                5,
                false
            ),
            Make(
                "kpi-13",
                "dead_stock",
                "Dead Stock Percentage",
                "Percentage of inventory without movement for 90+ days.",
                "Cost & Loss",
                "%",
                "lower_is_better",
                "(Dead Stock Value / Total Inventory Value) × 100",
                2.5m,
                3.8m,
                5.5m,
                4,
                false
            ),
            Make(
                "kpi-14",
                "warehouse_productivity",
                "Warehouse Productivity",
                "Average branch/inbound orders processed per warehouse labor hour.",
                "Operations",
                "orders/hr",
                "higher_is_better",
                "Total Processed Orders / Total Labor Hours",
                18.0m,
                15.5m,
                12.5m,
                5,
                true
            ),
            Make(
                "kpi-15",
                "order_processing_time",
                "Order Processing Time",
                "Average cycle time from branch order receipt to dispatch readiness.",
                "Operations",
                "hrs",
                "lower_is_better",
                "Total Processing Hours / Total Processed Orders",
                1.5m,
                2.0m,
                2.8m,
                4,
                true
            ),
            Make(
                "kpi-16",
                "expiry_rate",
                "Inventory Expiry Rate",
                "Percentage of handled perishable inventory lost due to expiration.",
                "Cost & Loss",
                "%",
                "lower_is_better",
                "(Expired Inventory Value / Total Handled Inventory Value) × 100",
                0.8m,
                1.2m,
                2.0m,
                5,
                true
            ),
        };
    }
}
