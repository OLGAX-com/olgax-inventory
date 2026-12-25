using Aurevix.Api.Modules.Warehouse.Contracts;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse;

public sealed partial class WarehouseWorkflowService
{
    public async Task<ReplenishmentRequestDto> CreateReplenishmentRequestAsync(
        CreateReplenishmentRequestInput input,
        string actor,
        CancellationToken ct
    )
    {
        if (string.IsNullOrWhiteSpace(input.Items))
            throw new WarehouseValidationException(nameof(input.Items), "Specify items to replenish.");

        var code = "RPL-" + Guid.NewGuid().ToString("N")[..16];
        var entity = new WarehouseReplenishmentRequest
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            ReplenishmentCode = code,
            ItemsSummary = input.Items.Trim(),
            QuantitiesSummary = input.Quantities.Trim(),
            DateLabel = DateTimeOffset.UtcNow.ToLocalTime().ToString("dd MMM yyyy"),
            PurchasingOfficer = string.IsNullOrWhiteSpace(input.PurchasingOfficer)
                ? ""
                : input.PurchasingOfficer.Trim(),
            Status = "Pending",
            Notes = input.Notes?.Trim() ?? string.Empty,
            CreatedAtUtc = DateTimeOffset.UtcNow,
        };
        db.WarehouseReplenishmentRequests.Add(entity);
        AddAudit(
            "Request",
            code,
            $"Recorded replenishment request {code} for {entity.ItemsSummary}.",
            actor,
            "Central Warehouse"
        );
        AddNotification(
            "All",
            $"Replenishment Requested ({code})",
            $"Requested {entity.ItemsSummary} from Purchasing.",
            "blue",
            "◈",
            "#2563eb",
            "requests"
        );
        await db.SaveChangesAsync(ct);

        return WarehouseDtoMapper.ToDto(entity);
    }

    public async Task<SupplyAdjustmentRequestDto> CreateSupplyAdjustmentAsync(
        CreateSupplyAdjustmentInput input,
        string actor,
        CancellationToken ct
    )
    {
        if (string.IsNullOrWhiteSpace(input.Product))
            throw new WarehouseValidationException(nameof(input.Product), "Select a product.");

        var code = "SUP-" + Guid.NewGuid().ToString("N")[..16];
        var entity = new WarehouseSupplyAdjustmentRequest
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            RequestCode = code,
            ProductSummary = input.Product.Trim(),
            CurrentQtyLabel = string.IsNullOrWhiteSpace(input.CurrentQty) ? "" : input.CurrentQty.Trim(),
            RequestedQtyLabel = input.RequestedQty.Trim(),
            DeliveryFrequency = string.IsNullOrWhiteSpace(input.DeliveryFrequency)
                ? ""
                : input.DeliveryFrequency.Trim(),
            EffectiveDate = input.EffectiveDate.Trim(),
            Reason = input.Reason.Trim(),
            RequestedBy = actor,
            Status = "Pending Review",
            CreatedAtUtc = DateTimeOffset.UtcNow,
        };
        db.WarehouseSupplyAdjustmentRequests.Add(entity);
        AddAudit(
            "Adjustment",
            code,
            $"Submitted recurring supply adjustment {code} for {entity.ProductSummary} ({entity.RequestedQtyLabel}).",
            actor,
            "Central Warehouse"
        );
        AddNotification(
            "All",
            $"Supply Adjustment {code}",
            $"Requested {entity.RequestedQtyLabel} ({entity.DeliveryFrequency}) for {entity.ProductSummary}.",
            "blue",
            "◈",
            "#2563eb",
            "adjustments"
        );
        await db.SaveChangesAsync(ct);

        return WarehouseDtoMapper.ToDto(entity);
    }

    public async Task<KpiRevisionRequestDto> CreateKpiRevisionRequestAsync(
        CreateKpiRevisionRequestInput input,
        string actor,
        CancellationToken ct
    )
    {
        var matches = kpis.GetDefinitions(DefaultWarehouseCode)
            .Where(d => string.Equals(d.Code, input.KpiCode.Trim(), StringComparison.OrdinalIgnoreCase))
            .ToList();
        RequireState(matches.Count == 1, "Choose a current warehouse KPI.");
        var definition = matches[0];
        RequireState(input.CurrentTarget == definition.TargetValue, "The target changed. Refresh the scorecard.");
        RequireState(
            input.RequestedTarget >= 0
                && input.RequestedTarget < 10_000_000_000_000_000m
                && (definition.Unit != "%" || input.RequestedTarget <= 100)
                && decimal.Round(input.RequestedTarget, 2) == input.RequestedTarget,
            "Check the target units and use up to two decimal places."
        );
        if (string.IsNullOrWhiteSpace(input.Reason))
            throw new WarehouseValidationException(
                nameof(input.Reason),
                "Provide a justification for the target revision."
            );

        var entity = new WarehouseKpiRevisionRequest
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            KpiCode = definition.Code,
            KpiName = definition.Name,
            CurrentTarget = definition.TargetValue,
            RequestedTarget = input.RequestedTarget,
            Reason = input.Reason.Trim(),
            RequestedBy = actor,
            Status = "Pending Audit",
            CreatedAtUtc = DateTimeOffset.UtcNow,
        };
        db.WarehouseKpiRevisionRequests.Add(entity);
        AddAudit(
            "KPI",
            entity.KpiCode,
            $"Requested KPI target revision for {entity.KpiName} ({entity.CurrentTarget} -> {entity.RequestedTarget}): {entity.Reason}",
            actor,
            "Central Warehouse"
        );
        AddNotification(
            "All",
            $"KPI Target Revision Requested ({entity.KpiName})",
            $"{actor} requested audit review for {entity.KpiName}.",
            "amber",
            "◈",
            "#d97706",
            "kpi"
        );
        await db.SaveChangesAsync(ct);

        return WarehouseDtoMapper.ToDto(entity);
    }
}
