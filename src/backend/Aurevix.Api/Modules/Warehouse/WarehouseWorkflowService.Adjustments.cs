using System.Globalization;
using Aurevix.Api.Modules.Warehouse.Contracts;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse;

public sealed partial class WarehouseWorkflowService
{
    /// <summary>
    /// Logs a physical-count stock correction request submitted by warehouse staff and records audit history.
    /// </summary>
    public async Task<StockAdjustmentDto> CreateAdjustmentAsync(CreateStockAdjustmentInput input, string actor, CancellationToken ct)
    {
        await EnsureAdjustmentHistorySchemaAsync(ct);
        var sku = input.Sku.Trim().ToUpperInvariant();
        var current = await db.WarehouseStockItems.AsNoTracking().SingleOrDefaultAsync(
            x => x.WarehouseCode == DefaultWarehouseCode && x.NormalizedSku == sku, ct)
            ?? throw new WarehouseValidationException("sku", "Select an existing warehouse SKU.");
        RequireState(input.RecordedQty == current.StockQty, "Stock has changed. Refresh before recording a count.");
        var code = await NextCodeAsync(
            "ADJ-WH-",
            db.WarehouseStockAdjustments.Where(a => a.WarehouseCode == DefaultWarehouseCode).Select(a => a.AdjustmentCode),
            82, 3, ct);
        var nowUtc = DateTimeOffset.UtcNow;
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
            DateLabel = FormatSriLankaDateTime(nowUtc),
            ReportedBy = actor,
            Status = "Pending Review",
            CreatedAtUtc = nowUtc,
        };
        db.WarehouseStockAdjustments.Add(entity);
        RecordAdjustmentHistory(entity, "Submitted", actor, nowUtc);
        var names = await ResolveDisplayNamesAsync([actor], ct);
        var actorName = names.GetValueOrDefault(actor, actor);
        AddAudit("Adjustment", code, $"Logged stock adjustment for {entity.ProductName} ({entity.Variance:+#;-#;0} units).", actorName, entity.Location);
        await db.SaveChangesAsync(ct);
        return new StockAdjustmentDto(entity.AdjustmentCode, entity.Sku, entity.ProductName, entity.Location, entity.RecordedQty, entity.CountedQty, entity.Variance, entity.Reason, entity.DateLabel, entity.ReportedBy, entity.Status, entity.CreatedAtUtc, actorName);
    }

    /// <summary>
    /// Approves a pending stock adjustment, updates live inventory and shelf occupancy, and logs ledger history.
    /// </summary>
    public async Task ApproveAdjustmentAsync(string adjustmentCode, string actor, CancellationToken ct)
    {
        await EnsureAdjustmentHistorySchemaAsync(ct);
        var adj = await db.WarehouseStockAdjustments
            .SingleOrDefaultAsync(a => a.WarehouseCode == DefaultWarehouseCode && a.AdjustmentCode == adjustmentCode, ct)
            ?? throw new WarehouseNotFoundException($"Stock adjustment '{adjustmentCode}' was not found.");

        RequireState(adj.Status == "Pending Review", "This adjustment was already reviewed.");
        adj.Status = "Approved";
        adj.Version++;

        var stock = await db.WarehouseStockItems
            .Include(s => s.Zone)
            .Include(s => s.ShelfLocation)
            .SingleOrDefaultAsync(s => s.WarehouseCode == DefaultWarehouseCode && s.Sku == adj.Sku, ct);
        if (stock is null || stock.StockQty != adj.RecordedQty)
            throw new WarehouseValidationException("recordedQty", "Stock changed or is missing. Review the count.");

        if (db.Database.IsNpgsql())
            await WarehouseStockEntrySchema.EnsureTableAsync(db, ct);

        var prevQty = stock.StockQty;
        var nowUtc = DateTimeOffset.UtcNow;
        stock.StockQty = adj.CountedQty;
        stock.UpdatedAtUtc = nowUtc;
        stock.Version++;
        var deltaQty = stock.StockQty - prevQty;

        await RefreshShelfOccupancyAsync(stock, ct);

        var actorNames = await ResolveDisplayNamesAsync([adj.ReportedBy, actor], ct);
        var reporterDisplay = actorNames.GetValueOrDefault(adj.ReportedBy, adj.ReportedBy);
        var managerDisplay = actorNames.GetValueOrDefault(actor, actor);

        db.WarehouseStockEntries.Add(new WarehouseStockEntryRecord
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            Sku = stock.Sku,
            Barcode = stock.Barcode,
            ProductName = stock.Name,
            EntryType = deltaQty >= 0 ? "Stock Correction (+)" : "Stock Correction (-)",
            AddedQty = deltaQty,
            StockBefore = prevQty,
            StockAfter = stock.StockQty,
            UnitPriceLkr = stock.UnitPriceLkr,
            TotalPriceLkr = Math.Abs(deltaQty) * stock.UnitPriceLkr,
            ExpiryDate = stock.ExpiryDate?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) ?? "N/A",
            ZoneCode = stock.Zone.Code,
            LocationSummary = $"{stock.Zone.Code} · {stock.Bin}",
            Actor = Limit($"Checked by {reporterDisplay} · Approved by {managerDisplay}", 120),
            Notes = Limit($"{adjustmentCode}: {adj.Reason}", WarehouseDefaults.MaxNoteLength),
            RecordedAtUtc = nowUtc,
        });

        AddAudit("Adjustment", adjustmentCode, $"Approved adjustment {adjustmentCode}; {adj.Sku} stock updated from {prevQty} to {adj.CountedQty} units.", actor, adj.Location);
        RecordAdjustmentHistory(adj, "Approved", actor, nowUtc);
        await db.SaveChangesAsync(ct);
    }

    /// <summary>
    /// Rejects a pending stock adjustment request without changing shelf stock and records decision history.
    /// </summary>
    public async Task RejectAdjustmentAsync(string adjustmentCode, string actor, CancellationToken ct)
    {
        await EnsureAdjustmentHistorySchemaAsync(ct);
        var adj = await db.WarehouseStockAdjustments
            .SingleOrDefaultAsync(a => a.WarehouseCode == DefaultWarehouseCode && a.AdjustmentCode == adjustmentCode, ct)
            ?? throw new WarehouseNotFoundException($"Stock adjustment '{adjustmentCode}' was not found.");

        RequireState(adj.Status == "Pending Review", "This adjustment was already reviewed.");
        var nowUtc = DateTimeOffset.UtcNow;
        adj.Status = "Rejected";
        adj.Version++;
        RecordAdjustmentHistory(adj, "Rejected", actor, nowUtc);
        AddAudit("Adjustment", adjustmentCode, $"Rejected adjustment {adjustmentCode}.", actor, adj.Location);
        await db.SaveChangesAsync(ct);
    }

    /// <summary>
    /// Allows staff (or a manager) to revise and resubmit a previously rejected stock correction request.
    /// </summary>
    public async Task<StockAdjustmentDto> ResubmitRejectedAdjustmentAsync(
        string adjustmentCode,
        CreateStockAdjustmentInput input,
        string actor,
        bool isManager,
        CancellationToken ct)
    {
        await EnsureAdjustmentHistorySchemaAsync(ct);
        var adj = await db.WarehouseStockAdjustments
            .SingleOrDefaultAsync(a => a.WarehouseCode == DefaultWarehouseCode && a.AdjustmentCode == adjustmentCode, ct)
            ?? throw new WarehouseNotFoundException($"Stock adjustment '{adjustmentCode}' was not found.");

        if (!isManager && !string.Equals(adj.ReportedBy, actor, StringComparison.OrdinalIgnoreCase))
            throw new UnauthorizedAccessException("You can only resubmit your own rejected stock correction requests.");

        RequireState(adj.Status == "Rejected", "Only rejected stock correction requests can be edited and resubmitted.");

        var sku = input.Sku.Trim().ToUpperInvariant();
        var current = await db.WarehouseStockItems.AsNoTracking().SingleOrDefaultAsync(
            x => x.WarehouseCode == DefaultWarehouseCode && x.NormalizedSku == sku, ct)
            ?? throw new WarehouseValidationException("sku", "Select an existing warehouse SKU.");

        RequireState(input.RecordedQty == current.StockQty, "Stock has changed. Refresh before resubmitting this count.");

        var nowUtc = DateTimeOffset.UtcNow;
        adj.Sku = current.Sku;
        adj.ProductName = current.Name;
        adj.Location = input.Location.Trim();
        adj.RecordedQty = current.StockQty;
        adj.CountedQty = input.CountedQty;
        adj.Variance = input.CountedQty - current.StockQty;
        adj.Reason = input.Reason.Trim();
        adj.DateLabel = FormatSriLankaDateTime(nowUtc);
        adj.CreatedAtUtc = nowUtc;
        adj.Status = "Pending Review";
        adj.Version++;

        var names = await ResolveDisplayNamesAsync([adj.ReportedBy, actor], ct);
        var reportedName = names.GetValueOrDefault(adj.ReportedBy, adj.ReportedBy);
        var actorName = names.GetValueOrDefault(actor, actor);
        RecordAdjustmentHistory(adj, "Resubmitted", actor, nowUtc);
        AddAudit("Adjustment", adj.AdjustmentCode, $"Resubmitted rejected adjustment {adj.AdjustmentCode} for {adj.ProductName} ({adj.Variance:+#;-#;0} units).", actorName, adj.Location);
        AddNotification("All", $"Resubmitted Correction {adj.AdjustmentCode}", $"{actorName} updated and resubmitted {adj.ProductName} ({adj.Variance:+#;-#;0} units) for review.", "blue", "◈", WarehouseDefaults.AccentInfo, "adjustments:corrections");
        await db.SaveChangesAsync(ct);

        return new StockAdjustmentDto(adj.AdjustmentCode, adj.Sku, adj.ProductName, adj.Location, adj.RecordedQty, adj.CountedQty, adj.Variance, adj.Reason, adj.DateLabel, adj.ReportedBy, adj.Status, adj.CreatedAtUtc, reportedName);
    }

    /// <summary>
    /// Permanently deletes a rejected stock correction request after writing a deletion history record.
    /// </summary>
    public async Task DeleteRejectedAdjustmentAsync(
        string adjustmentCode,
        string actor,
        bool isManager,
        CancellationToken ct)
    {
        await EnsureAdjustmentHistorySchemaAsync(ct);
        var adj = await db.WarehouseStockAdjustments
            .SingleOrDefaultAsync(a => a.WarehouseCode == DefaultWarehouseCode && a.AdjustmentCode == adjustmentCode, ct)
            ?? throw new WarehouseNotFoundException($"Stock adjustment '{adjustmentCode}' was not found.");

        if (!isManager && !string.Equals(adj.ReportedBy, actor, StringComparison.OrdinalIgnoreCase))
            throw new UnauthorizedAccessException("You can only delete your own rejected stock correction requests.");

        RequireState(adj.Status == "Rejected", "Only rejected stock correction requests can be deleted.");

        var nowUtc = DateTimeOffset.UtcNow;
        var names = await ResolveDisplayNamesAsync([actor], ct);
        var actorName = names.GetValueOrDefault(actor, actor);
        RecordAdjustmentHistory(adj, "Deleted", actor, nowUtc);
        db.WarehouseStockAdjustments.Remove(adj);
        AddAudit("Adjustment", adj.AdjustmentCode, $"Deleted rejected stock correction request {adj.AdjustmentCode} ({adj.ProductName}).", actorName, adj.Location);
        await db.SaveChangesAsync(ct);
    }

    /// <summary>
    /// Persists an immutable timeline snapshot for any stock correction lifecycle transition.
    /// </summary>
    private void RecordAdjustmentHistory(
        WarehouseStockAdjustment adj,
        string actionType,
        string actionBy,
        DateTimeOffset nowUtc)
    {
        db.WarehouseAdjustmentHistories.Add(new WarehouseAdjustmentHistoryRecord
        {
            Id = Guid.NewGuid(),
            WarehouseCode = adj.WarehouseCode,
            AdjustmentCode = adj.AdjustmentCode,
            Sku = adj.Sku,
            ProductName = adj.ProductName,
            Location = adj.Location,
            RecordedQty = adj.RecordedQty,
            CountedQty = adj.CountedQty,
            Variance = adj.Variance,
            Reason = adj.Reason,
            DateLabel = FormatSriLankaDateTime(nowUtc),
            ReportedBy = adj.ReportedBy,
            ActionBy = actionBy,
            ActionType = actionType,
            Status = adj.Status,
            RecordedAtUtc = nowUtc,
        });
    }

    private Task EnsureAdjustmentHistorySchemaAsync(CancellationToken ct) =>
        db.Database.IsNpgsql()
            ? WarehouseAdjustmentHistorySchema.EnsureTableAsync(db, ct)
            : Task.CompletedTask;

    /// <summary>
    /// Refreshes a shelf's occupancy status based on whether any active stock remains on it.
    /// </summary>
    private async Task RefreshShelfOccupancyAsync(WarehouseStockItem stock, CancellationToken ct)
    {
        if (stock.ShelfLocation is null || stock.ShelfLocation.Status == "Unavailable / Maintenance")
            return;

        if (stock.StockQty > 0)
        {
            stock.ShelfLocation.Status = "Occupied";
            stock.ShelfLocation.Version++;
            return;
        }

        var trackedOnShelf = db.WarehouseStockItems.Local
            .Where(s => s.ShelfLocationId == stock.ShelfLocationId)
            .ToList();
        if (trackedOnShelf.Any(s => s.StockQty > 0))
        {
            stock.ShelfLocation.Status = "Occupied";
            stock.ShelfLocation.Version++;
            return;
        }

        var trackedIds = trackedOnShelf.Select(s => s.Id).ToHashSet();
        var shelfStillUsed = await db.WarehouseStockItems.AnyAsync(
            s => s.ShelfLocationId == stock.ShelfLocationId && !trackedIds.Contains(s.Id) && s.StockQty > 0, ct);
        stock.ShelfLocation.Status = shelfStillUsed ? "Occupied" : "Available";
        stock.ShelfLocation.Version++;
    }
}
