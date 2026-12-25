using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse;

public sealed partial class WarehouseWorkflowService
{
    public async Task ApproveBranchRequestAsync(string requestCode, string actor, CancellationToken ct)
    {
        var req = await db
            .WarehouseBranchRequests.Include(r => r.Items)
            .SingleOrDefaultAsync(r => r.WarehouseCode == DefaultWarehouseCode && r.RequestCode == requestCode, ct)
            ?? throw new WarehouseNotFoundException($"Branch request '{requestCode}' was not found.");

        RequireState(req.Status == "Pending", "Only pending requests can be approved.");
        RequireState(req.Items.Count != 0 && req.Items.All(line => line.Quantity > 0), "Check the request lines.");
        req.Status = "Approved";
        req.Version++;

        var stockItems = await db
            .WarehouseStockItems.Include(s => s.Zone)
            .Include(s => s.ShelfLocation)
            .Where(s => s.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct);

        var existingPicking = await db
            .WarehousePickingTasks.Where(p => p.WarehouseCode == DefaultWarehouseCode && p.RequestCode == requestCode)
            .ToListAsync(ct);

        int idx = 0;
        foreach (var line in req.Items)
        {
            idx++;
            var stock = stockItems.FirstOrDefault(s =>
                string.Equals(s.Sku, line.Sku, StringComparison.OrdinalIgnoreCase)
            ) ?? throw new WarehouseValidationException("sku", $"No warehouse stock record exists for {line.Sku}.");
            RequireState(
                !stock.IsQuarantined && stock.StockQty >= line.Quantity,
                $"Insufficient available stock for {line.Sku}. Review inventory before approving."
            );
            stock.StockQty -= line.Quantity;
            stock.UpdatedAtUtc = DateTimeOffset.UtcNow;
            stock.Version++;
            if (stock.ShelfLocation is not null)
                await WarehouseShelfRules.RefreshStatusAsync(db, stock.ShelfLocation, ct);

            if (existingPicking.Count == 0)
                AddPickingTask(req, line, stock, idx, null);
        }

        await SyncLinkedBranchEntriesAsync(req, "Approved", creditBranchStock: false, ct);
        AddAudit(
            "Dispatch",
            requestCode,
            $"Approved dispatch of {req.TotalUnits} units to {req.BranchName}.",
            actor,
            req.DestinationBay
        );
        AddNotification(
            "All",
            $"Branch Request {requestCode} Approved",
            $"{req.TotalUnits} units queued for picking to {req.BranchName}.",
            "blue",
            "◈",
            "#2563eb",
            "requests"
        );
        await db.SaveChangesAsync(ct);
    }

    public async Task RejectBranchRequestAsync(string requestCode, string reason, string actor, CancellationToken ct)
    {
        var req = await db.WarehouseBranchRequests.SingleOrDefaultAsync(
            r => r.WarehouseCode == DefaultWarehouseCode && r.RequestCode == requestCode,
            ct
        ) ?? throw new WarehouseNotFoundException($"Branch request '{requestCode}' was not found.");

        RequireState(req.Status == "Pending", "Only pending requests can be rejected.");
        req.Status = "Rejected";
        req.Remarks = reason.Trim();
        req.Version++;
        await SyncLinkedBranchEntriesAsync(req, "Rejected", creditBranchStock: false, ct);
        AddAudit("Dispatch", requestCode, $"Rejected request {requestCode}: {req.Remarks}", actor, req.DestinationBay);
        await db.SaveChangesAsync(ct);
    }

    public async Task CreatePickingListAsync(
        string requestCode,
        string? assignedStaff,
        string actor,
        CancellationToken ct
    )
    {
        var req = await db
            .WarehouseBranchRequests.Include(r => r.Items)
            .SingleOrDefaultAsync(r => r.WarehouseCode == DefaultWarehouseCode && r.RequestCode == requestCode, ct)
            ?? throw new WarehouseNotFoundException($"Branch request '{requestCode}' was not found.");

        RequireState(req.Status == "Approved", "Approve the request before creating a picking list.");
        if (!string.IsNullOrWhiteSpace(assignedStaff))
            assignedStaff = await ResolveAssigneeAsync(assignedStaff, ct);
        if (
            await db.WarehousePickingTasks.AnyAsync(
                p => p.WarehouseCode == DefaultWarehouseCode && p.RequestCode == requestCode,
                ct
            )
        )
            return;

        var stockItems = await db
            .WarehouseStockItems.Include(s => s.Zone)
            .Where(s => s.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct);
        int idx = 0;
        foreach (var line in req.Items)
        {
            idx++;
            var stock = stockItems.FirstOrDefault(s =>
                string.Equals(s.Sku, line.Sku, StringComparison.OrdinalIgnoreCase)
            ) ?? throw new WarehouseValidationException("sku", $"No warehouse stock record exists for {line.Sku}.");
            AddPickingTask(req, line, stock, idx, assignedStaff);
        }
        AddAudit("Dispatch", requestCode, $"Created picking list for {requestCode}.", actor, req.DestinationBay);
        await db.SaveChangesAsync(ct);
    }

    private void AddPickingTask(
        WarehouseBranchRequest request,
        WarehouseBranchRequestItem line,
        WarehouseStockItem stock,
        int index,
        string? assignee
    )
    {
        db.WarehousePickingTasks.Add(
            new WarehousePickingTask
            {
                Id = Guid.NewGuid(),
                WarehouseCode = DefaultWarehouseCode,
                TaskCode = $"PKL-{request.RequestCode.Replace("BREQ-", "")}-{index:00}",
                RequestCode = request.RequestCode,
                BranchName = request.BranchName,
                BranchCode = request.BranchCode,
                Department = stock.Zone.Name,
                AssignedStaff = assignee?.Trim() ?? string.Empty,
                ProductName = line.ProductName,
                Sku = stock.Sku,
                Barcode = stock.Barcode,
                BatchNumber = stock.BatchNumber,
                ExpiryDate = stock.ExpiryDate?.ToString("yyyy-MM-dd") ?? "",
                StorageLocation = stock.Zone.Name,
                RackShelf = $"{stock.Rack} · {stock.Bin}",
                ApprovedQty = line.Quantity,
                RemainingQty = line.Quantity,
                Status = "Pending",
                UpdatedAtUtc = DateTimeOffset.UtcNow,
            }
        );
    }

    private async Task SyncBranchEntriesAsync(CancellationToken ct)
    {
        var pendingBranchRequests = await db
            .BranchEntries.AsNoTracking()
            .Where(e => e.Kind == "Warehouse request" && e.ProductSkuId != null)
            .ToListAsync(ct);
        if (pendingBranchRequests.Count == 0)
            return;

        var existingGroupIds = (
            await db
                .WarehouseBranchRequests.AsNoTracking()
                .Where(r => r.BranchEntryGroupId != null)
                .Select(r => r.BranchEntryGroupId!.Value)
                .ToListAsync(ct)
        ).ToHashSet();

        var groups = pendingBranchRequests
            .GroupBy(e => e.RequestGroupId ?? e.Id)
            .Where(g => !existingGroupIds.Contains(g.Key))
            .ToList();
        if (groups.Count == 0)
            return;

        var locations = await db.Locations.AsNoTracking().ToDictionaryAsync(l => l.Id, ct);
        var skus = await db.ProductSkus.AsNoTracking().ToDictionaryAsync(s => s.Id, ct);
        var products = await db.Products.AsNoTracking().ToDictionaryAsync(p => p.Id, ct);

        foreach (var group in groups)
        {
            var first = group.First();
            if (!locations.TryGetValue(first.LocationId, out var branchLoc))
                continue;
            var shortCode = group.Key.ToString("N")[..16].ToUpperInvariant();
            var items = new List<WarehouseBranchRequestItem>();
            foreach (var line in group)
            {
                if (!line.ProductSkuId.HasValue || !skus.TryGetValue(line.ProductSkuId.Value, out var sku))
                    continue;
                var productName = products.TryGetValue(sku.ProductId, out var prod) ? prod.Name : sku.Sku;
                items.Add(
                    new WarehouseBranchRequestItem
                    {
                        Id = Guid.NewGuid(),
                        Sku = sku.Sku,
                        ProductName = productName,
                        Quantity = line.Quantity,
                    }
                );
            }
            if (items.Count == 0)
                continue;

            var status = first.Status switch
            {
                "Approved" => "Approved",
                "Rejected" => "Rejected",
                "Dispatched" => "Dispatched",
                _ => "Pending",
            };
            db.WarehouseBranchRequests.Add(
                new WarehouseBranchRequest
                {
                    Id = Guid.NewGuid(),
                    WarehouseCode = DefaultWarehouseCode,
                    RequestCode = $"BREQ-{shortCode}",
                    BranchName = branchLoc.Name,
                    BranchCode = branchLoc.Code,
                    RequestedDateLabel = first.CreatedUtc.ToLocalTime().ToString("dd MMM · HH:mm"),
                    TotalUnits = items.Sum(i => i.Quantity),
                    Priority = string.IsNullOrWhiteSpace(first.Priority) ? "Standard" : first.Priority!,
                    Status = status,
                    DestinationBay = "",
                    Remarks = Limit(first.Note, WarehouseLimits.RequestRemarksLength),
                    BranchEntryGroupId = group.Key,
                    BranchLocationId = branchLoc.Id,
                    CreatedAtUtc = new DateTimeOffset(DateTime.SpecifyKind(first.CreatedUtc, DateTimeKind.Utc)),
                    Items = items,
                }
            );
            AddNotification(
                "All",
                $"Branch Request BREQ-{shortCode}",
                $"{branchLoc.Name} requested {items.Sum(i => i.Quantity)} units.",
                "blue",
                "◈",
                "#2563eb",
                "requests"
            );
        }

        await db.SaveChangesAsync(ct);
    }

    private async Task SyncLinkedBranchEntriesAsync(
        WarehouseBranchRequest req,
        string branchEntryStatus,
        bool creditBranchStock,
        CancellationToken ct
    )
    {
        if (!req.BranchEntryGroupId.HasValue)
            return;
        var groupId = req.BranchEntryGroupId.Value;
        var entries = await db
            .BranchEntries.Where(e => e.Kind == "Warehouse request" && (e.RequestGroupId == groupId || e.Id == groupId))
            .ToListAsync(ct);
        if (entries.Count == 0)
            return;

        foreach (var entry in entries)
        {
            entry.Status = branchEntryStatus;
            entry.ReviewedUtc = DateTime.UtcNow;
            if (creditBranchStock && entry.ProductSkuId.HasValue && entry.Quantity > 0)
            {
                var stock = await db.BranchStocks.FindAsync([entry.LocationId, entry.ProductSkuId.Value], ct);
                if (stock is null)
                {
                    db.BranchStocks.Add(
                        new Modules.Branch.BranchStock
                        {
                            LocationId = entry.LocationId,
                            ProductSkuId = entry.ProductSkuId.Value,
                            Quantity = entry.Quantity,
                            Threshold = 10,
                            Version = Guid.NewGuid(),
                        }
                    );
                }
                else
                {
                    stock.Quantity += entry.Quantity;
                    stock.Version = Guid.NewGuid();
                }
            }
        }
    }
}
