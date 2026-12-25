using System.ComponentModel.DataAnnotations;

namespace Aurevix.Api.Modules.Warehouse.Kpi;

public sealed record KpiThresholdsDto
{
    public decimal Good { get; init; }
    public decimal Warning { get; init; }
}

public sealed record KpiDefinitionDto
{
    public required string Id { get; init; }
    public required string Code { get; init; }
    public required string Name { get; init; }
    public required string Description { get; init; }
    public required string Category { get; init; }
    public required string Unit { get; init; }
    public required string Direction { get; init; }
    public required string FormulaText { get; init; }
    public decimal TargetValue { get; init; }
    public decimal? PreviousValue { get; init; }
    public required KpiThresholdsDto Thresholds { get; init; }
    public int Weight { get; init; }
    public required string WarehouseId { get; init; }
    public bool Active { get; init; }
    public bool StaffRelevant { get; init; }
    public required string LastUpdated { get; init; }
}

public sealed record KpiOperationalInputsDto
{
    public decimal AccuratelyCountedItems { get; init; }
    public decimal TotalCountedItems { get; init; }
    public decimal AvailableActiveSkus { get; init; }
    public decimal RequiredActiveSkus { get; init; }
    public decimal CostOfGoodsSoldLkr { get; init; }
    public decimal AverageInventoryValueLkr { get; init; }
    public decimal UnfulfilledDemandLines { get; init; }
    public decimal TotalDemandLines { get; init; }
    public decimal FullyFulfilledOrders { get; init; }
    public decimal TotalEligibleOrders { get; init; }
    public decimal CorrectlyPickedLines { get; init; }
    public decimal TotalPickedLines { get; init; }
    public decimal OccupiedCapacityUnits { get; init; }
    public decimal TotalUsableCapacityUnits { get; init; }
    public decimal WastedInventoryValueLkr { get; init; }
    public decimal TotalHandledInventoryValueLkr { get; init; }
    public decimal UnexplainedLossValueLkr { get; init; }
    public decimal ExpectedInventoryValueLkr { get; init; }
    public decimal AccuratelyReceivedPoLines { get; init; }
    public decimal TotalReceivedPoLines { get; init; }
    public decimal OnTimeDispatches { get; init; }
    public decimal TotalDueDispatches { get; init; }
    public decimal OnTimeSupplierDeliveries { get; init; }
    public decimal TotalSupplierDeliveries { get; init; }
    public decimal DeadStockValueLkr { get; init; }
    public decimal TotalInventoryValueLkr { get; init; }
    public decimal TotalProcessedOrders { get; init; }
    public decimal TotalLaborHours { get; init; }
    public decimal TotalProcessingHours { get; init; }
    public decimal ExpiredInventoryValueLkr { get; init; }
}

public sealed record KpiComputedMetricDto
{
    public required KpiDefinitionDto Definition { get; init; }
    public decimal? CurrentValue { get; init; }
    public decimal? AchievementPct { get; init; }
    public decimal? DeltaValue { get; init; }
    public bool? DeltaImproved { get; init; }
    public required string Status { get; init; }
    public required string StatusLabel { get; init; }
    public string? MissingReason { get; init; }
}

public sealed record KpiAlertDto
{
    public required string Id { get; init; }
    public required string KpiCode { get; init; }
    public required string Title { get; init; }
    public required string Detail { get; init; }
    public required string Severity { get; init; }
    public required string TriggeredAt { get; init; }
    public required string TargetPage { get; init; }
    public bool Acknowledged { get; init; }
}

public sealed record KpiTrendPointDto
{
    public required string Label { get; init; }
    public decimal OverallScore { get; init; }
    public decimal TargetScore { get; init; }
    public decimal InventoryAccuracy { get; init; }
    public decimal OrderFulfillment { get; init; }
    public decimal PickingAccuracy { get; init; }
    public decimal Productivity { get; init; }
    public int ReceivedUnits { get; init; }
    public int DispatchedUnits { get; init; }
    public decimal WastageLkr { get; init; }
    public decimal ExpiredLkr { get; init; }
    public decimal SupplierOnTime { get; init; }
    public decimal SpaceUtilization { get; init; }
}

public sealed record KpiDashboardResponseDto
{
    public required string Mode { get; init; }
    public bool DataSourceAvailable { get; init; }
    public required IReadOnlyList<string> MissingSources { get; init; }
    public required string WarehouseName { get; init; }
    public required string WarehouseId { get; init; }
    public required string GeneratedAt { get; init; }
    public required IReadOnlyList<KpiComputedMetricDto> Metrics { get; init; }
    public decimal? OverallScore { get; init; }
    public required IReadOnlyList<KpiAlertDto> Alerts { get; init; }
    public required IReadOnlyList<KpiTrendPointDto> Trends { get; init; }
}

public sealed class KpiUpsertRequest
{
    public string? Id { get; set; }

    [Required]
    public string Code { get; set; } = string.Empty;

    [Required]
    public string Name { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;

    [Required]
    public string Category { get; set; } = "Operations";

    [Required]
    public string Unit { get; set; } = "%";

    [Required]
    public string Direction { get; set; } = "higher_is_better";

    [Required]
    public string FormulaText { get; set; } = string.Empty;
    public decimal TargetValue { get; set; }
    public decimal GoodThreshold { get; set; }
    public decimal WarningThreshold { get; set; }

    [Range(1, 100)]
    public int Weight { get; set; } = 5;

    [Required]
    public string WarehouseId { get; set; } = WarehouseCodes.Central;
    public bool Active { get; set; } = true;
    public bool StaffRelevant { get; set; } = true;
}

public sealed class KpiToggleRequest
{
    public bool Active { get; set; }
}
