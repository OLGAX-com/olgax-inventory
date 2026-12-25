using System.Collections.Concurrent;

namespace Aurevix.Api.Modules.Warehouse.Kpi;

/// <summary>
/// Calculates the warehouse KPIs, compares them with their targets and builds the weighted overall score.
/// Changed definitions are kept in memory only, so they return to the defaults when the API restarts.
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
        foreach (var def in WarehouseKpiDefaults.Create())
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
            WarehouseName = $"Central Warehouse ({warehouseId})",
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
}
