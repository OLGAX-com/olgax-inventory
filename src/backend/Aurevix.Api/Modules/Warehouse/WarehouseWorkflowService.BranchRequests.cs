using Aurevix.Api.Modules.Branch;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse;

public sealed partial class WarehouseWorkflowService
{
    // New submissions capture the warehouse SKU. Keep the existing historical rice alias readable.
    private static bool SameSku(string warehouseSku, string sku) =>
        string.Equals(warehouseSku, sku, StringComparison.OrdinalIgnoreCase) ||
        (string.Equals(sku, "SAMPLE-RICE-01", StringComparison.OrdinalIgnoreCase) &&
         string.Equals(warehouseSku, "SKU-R25", StringComparison.OrdinalIgnoreCase));

    private async Task<List<(BranchEntry Entry, string Sku)>> LinkedLinesAsync(
        WarehouseBranchRequest request, CancellationToken ct)
    {
        if (request.BranchEntryGroupId is not Guid groupId) return [];
        var destination = await supply.CentralAsync(ct);
        RequireState(destination != null && request.WarehouseCode == DefaultWarehouseCode,
            "The central warehouse assignment is unavailable.");
        var rows = await (
            from entry in db.BranchEntries
            join sku in db.ProductSkus on entry.ProductSkuId equals sku.Id
            join location in db.Locations on entry.DestinationId equals location.Id
            where entry.Kind == BranchEntryRules.WarehouseRequest
                && entry.LocationId == request.BranchLocationId
                && (entry.RequestGroupId ?? entry.Id) == groupId
                && location.Id == destination!.Id && location.Type == "Warehouse"
            select new
            {
                Entry = entry,
                Sku = db.BranchRequestEvents.Where(e => e.EntryId == entry.Id && e.WarehouseSku != null)
                    .Select(e => e.WarehouseSku).FirstOrDefault() ?? sku.Sku,
            }
        ).ToListAsync(ct);
        RequireState(rows.Count > 0, "The assigned branch request is unavailable.");
        return rows.Select(row => (row.Entry, row.Sku)).ToList();
    }

    // The caller commits the stock, request, audit and journal changes together in SaveChanges.
    private void RecordStep(BranchEntry entry, string actor, string stage, int quantity, string? comment)
    {
        entry.ReviewedUtc = DateTime.UtcNow;
        db.BranchRequestEvents.Add(new BranchRequestEvent
        {
            EntryId = entry.Id,
            OccurredUtc = entry.ReviewedUtc.Value,
            Actor = actor,
            Stage = stage,
            Quantity = quantity,
            Comment = comment,
        });
    }

    private async Task ReviewLinkedEntriesAsync(
        WarehouseBranchRequest request, string actor, string? comment, CancellationToken ct)
    {
        foreach (var (entry, _) in await LinkedLinesAsync(request, ct))
        {
            RequireState(entry.Status == "Pending", "The branch has already received a decision.");
            entry.Status = request.Status;
            RecordStep(entry, actor, request.Status, entry.Quantity, comment);
        }
    }

    private async Task RecordPickingStepAsync(
        WarehousePickingTask task, string actor, string action, string? note, CancellationToken ct)
    {
        var request = await db.WarehouseBranchRequests.AsNoTracking().SingleOrDefaultAsync(
            r => r.WarehouseCode == task.WarehouseCode && r.RequestCode == task.RequestCode, ct);
        if (request?.BranchEntryGroupId == null) return;
        var lines = await LinkedLinesAsync(request, ct);
        var entry = lines.SingleOrDefault(l => SameSku(task.Sku, l.Sku)).Entry;
        RequireState(entry?.Status == "Approved", "No approved request line matches this picking task.");
        var stage = action switch
        {
            "assign" => "Assigned",
            "verify" => "Verified",
            _ => task.Status,
        };
        var comment = action switch
        {
            "assign" => task.AssignedStaff,
            "discrepancy" or "hold_dispatch" => task.DiscrepancyNote,
            _ => note?.Trim(),
        };
        RecordStep(entry!, actor, stage, task.PickedQty, comment);
    }

    private async Task FinishLineAsync(
        WarehousePickingTask task, string actor, string? rejection, CancellationToken ct)
    {
        var request = await db.WarehouseBranchRequests.SingleOrDefaultAsync(
            r => r.WarehouseCode == task.WarehouseCode && r.RequestCode == task.RequestCode, ct);
        if (request == null && rejection != null) return; // Standalone warehouse tasks have no branch.
        RequireState(request?.Status == "Approved", "An approved request is required.");
        // Serialize concurrent completions using the existing request concurrency token.
        request!.Version++;
        var others = await db.WarehousePickingTasks.AsNoTracking()
            .Where(t => t.WarehouseCode == task.WarehouseCode && t.RequestCode == task.RequestCode && t.Id != task.Id)
            .Select(t => new { t.Status, t.Sku, t.ApprovedQty, t.PickedQty, t.TaskCode }).ToListAsync(ct);
        if (others.All(t => t.Status is "Completed" or "Rejected"))
        {
            request.Status = rejection == null || others.Any(t => t.Status == "Completed") ? "Dispatched" : "Rejected";
            if (rejection != null) request.Remarks = rejection;
        }
        if (request.BranchEntryGroupId == null) return;

        var lines = await LinkedLinesAsync(request, ct);
        var line = lines.SingleOrDefault(l => SameSku(task.Sku, l.Sku)).Entry;
        RequireState(line?.Status == "Approved" && line.Quantity == task.ApprovedQty,
            "A matching approved request line is required.");
        line!.Status = rejection == null ? "Dispatched" : "Rejected";
        RecordStep(line, actor, line.Status, rejection == null ? task.PickedQty : 0, rejection);
        if (rejection == null)
            await CreditLineAsync(line, task.PickedQty, ct);

        // Before per-line dispatch a completed sibling stayed Approved and uncredited until
        // the last task. Carry it forward once when a manager closes another line in that order.
        foreach (var previous in others.Where(t => t.Status is "Completed" or "Rejected"))
        {
            var sibling = lines.SingleOrDefault(l => SameSku(previous.Sku, l.Sku)).Entry;
            if (sibling?.Status != "Approved") continue;
            RequireState(sibling.Quantity == previous.ApprovedQty, "Check the prior approved quantity.");
            var dispatched = previous.Status == "Completed";
            if (dispatched) await CreditLineAsync(sibling, previous.PickedQty, ct);
            sibling.Status = dispatched ? "Dispatched" : "Rejected";
            RecordStep(sibling, actor, sibling.Status, dispatched ? previous.PickedQty : 0,
                $"Reconciled prior warehouse task {previous.TaskCode} ({previous.Status}).");
        }
    }

    private async Task DebitDispatchAsync(WarehousePickingTask task, CancellationToken ct)
    {
        if (!await supply.DeferredRequests.ContainsAsync(task.RequestCode, ct)) return;
        RequireState(task.PickedQty > 0 && task.PickedQty == task.ApprovedQty,
            "Verify all approved units before dispatch.");
        var stock = await db.WarehouseStockItems.Include(s => s.ShelfLocation)
            .SingleOrDefaultAsync(s => s.WarehouseCode == DefaultWarehouseCode && s.Sku == task.Sku, ct)
            ?? throw new WarehouseValidationException("sku", "The warehouse product is no longer available.");
        var available = await supply.CatalogAsync(Guid.Empty, ct, [stock.Id], task.RequestCode);
        RequireState(available.Count == 1 && available[0].StockQty >= task.PickedQty,
            $"Insufficient eligible stock for {task.Sku}. Review inventory before dispatch.");
        stock.StockQty -= task.PickedQty;
        stock.UpdatedAtUtc = DateTimeOffset.UtcNow;
        stock.Version++;
        await RefreshShelfOccupancyAsync(stock, ct);
    }

    private async Task CreditLineAsync(BranchEntry line, int units, CancellationToken ct)
    {
        RequireState(units == line.Quantity && units > 0, "All approved units must be picked before dispatch.");
        var skuId = line.ProductSkuId!.Value;
        var stock = await db.BranchStocks.FindAsync([line.LocationId, skuId], ct);
        if (stock == null)
        {
            stock = new BranchStock { LocationId = line.LocationId, ProductSkuId = skuId, Threshold = 10 };
            db.BranchStocks.Add(stock);
        }
        RequireState(stock.Quantity <= int.MaxValue - units, "Branch stock would exceed the quantity limit.");
        stock.Quantity += units;
        stock.Version = Guid.NewGuid();
    }
}
