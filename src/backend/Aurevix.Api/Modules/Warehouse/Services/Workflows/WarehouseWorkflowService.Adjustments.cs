using Aurevix.Api.Modules.Warehouse.Contracts;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse;

public sealed partial class WarehouseWorkflowService
{
    public async Task<StockAdjustmentDto> CreateAdjustmentAsync(
        CreateStockAdjustmentInput input,
        string actor,
        CancellationToken ct
    )
    {
        var sku = input.Sku.Trim().ToUpperInvariant();
        var current = await db
            .WarehouseStockItems.AsNoTracking()
            .SingleOrDefaultAsync(x => x.WarehouseCode == DefaultWarehouseCode && x.NormalizedSku == sku, ct)
            ?? throw new WarehouseValidationException("sku", "Select an existing warehouse SKU.");
        RequireState(input.RecordedQty == current.StockQty, "Stock has changed. Refresh before recording a count.");
        var code = $"ADJ-WH-{Guid.NewGuid().ToString("N")[..16]}";
        var entity = new WarehouseStockAdjustment
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            AdjustmentCode = code,
            Sku = current.Sku,
            ProductName = current.Name,
            Location = input.Location.Trim(),
            RecordedQty = input.RecordedQty,
            CountedQty = input.CountedQty,
            Variance = input.CountedQty - input.RecordedQty,
            Reason = input.Reason.Trim(),
            DateLabel = DateTimeOffset.UtcNow.ToString("dd MMM yyyy HH:mm 'UTC'"),
            ReportedBy = actor,
            Status = "Pending Review",
            CreatedAtUtc = DateTimeOffset.UtcNow,
        };
        db.WarehouseStockAdjustments.Add(entity);
        AddAudit(
            "Adjustment",
            code,
            $"Logged stock adjustment for {entity.ProductName} ({entity.Variance:+#;-#;0} units).",
            actor,
            entity.Location
        );
        await db.SaveChangesAsync(ct);
        return WarehouseDtoMapper.ToDto(entity);
    }

    public async Task ApproveAdjustmentAsync(string adjustmentCode, string actor, CancellationToken ct)
    {
        var adj = await db.WarehouseStockAdjustments.SingleOrDefaultAsync(
            a => a.WarehouseCode == DefaultWarehouseCode && a.AdjustmentCode == adjustmentCode,
            ct
        ) ?? throw new WarehouseNotFoundException($"Stock adjustment '{adjustmentCode}' was not found.");

        RequireState(adj.Status == "Pending Review", "This adjustment was already reviewed.");
        adj.Status = "Approved";
        adj.Version++;

        var stock = await db
            .WarehouseStockItems.Include(s => s.ShelfLocation)
            .SingleOrDefaultAsync(s => s.WarehouseCode == DefaultWarehouseCode && s.Sku == adj.Sku, ct);
        if (stock is null || stock.StockQty != adj.RecordedQty)
            throw new WarehouseValidationException("recordedQty", "Stock changed or is missing. Review the count.");
        stock.StockQty = adj.CountedQty;
        stock.UpdatedAtUtc = DateTimeOffset.UtcNow;
        stock.Version++;
        if (stock.ShelfLocation is not null)
            await WarehouseShelfRules.RefreshStatusAsync(db, stock.ShelfLocation, ct);
        AddAudit(
            "Adjustment",
            adjustmentCode,
            $"Approved adjustment {adjustmentCode}; {adj.Sku} stock updated to {adj.CountedQty} units.",
            actor,
            adj.Location
        );
        await db.SaveChangesAsync(ct);
    }

    public async Task RejectAdjustmentAsync(string adjustmentCode, string actor, CancellationToken ct)
    {
        var adj = await db.WarehouseStockAdjustments.SingleOrDefaultAsync(
            a => a.WarehouseCode == DefaultWarehouseCode && a.AdjustmentCode == adjustmentCode,
            ct
        ) ?? throw new WarehouseNotFoundException($"Stock adjustment '{adjustmentCode}' was not found.");

        RequireState(adj.Status == "Pending Review", "This adjustment was already reviewed.");
        adj.Status = "Rejected";
        adj.Version++;
        AddAudit("Adjustment", adjustmentCode, $"Rejected adjustment {adjustmentCode}.", actor, adj.Location);
        await db.SaveChangesAsync(ct);
    }
}
