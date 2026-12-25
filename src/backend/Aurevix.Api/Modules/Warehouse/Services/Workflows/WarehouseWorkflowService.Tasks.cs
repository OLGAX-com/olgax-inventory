using Aurevix.Api.Auth;
using Aurevix.Api.Modules.Warehouse.Contracts;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse;

public sealed partial class WarehouseWorkflowService
{
    public async Task<StaffTaskDto> CreateStaffTaskAsync(CreateStaffTaskInput input, string actor, CancellationToken ct)
    {
        var tone = input.Tone.Trim().ToLowerInvariant() is "blue" or "amber" or "green" or "red"
            ? input.Tone.Trim().ToLowerInvariant()
            : "blue";
        var code = $"TSK-{Guid.NewGuid().ToString("N")[..8].ToUpperInvariant()}";
        var entity = new WarehouseStaffTask
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            TaskCode = code,
            Title = input.Title.Trim(),
            Detail = input.Detail.Trim(),
            Status = "Pending",
            Tone = tone,
            ReferenceCode = string.IsNullOrWhiteSpace(input.ReferenceCode) ? null : input.ReferenceCode.Trim(),
            UpdatedAtUtc = DateTimeOffset.UtcNow,
        };
        db.WarehouseStaffTasks.Add(entity);
        AddAudit("Task", code, $"Assigned shift task '{entity.Title}'.", actor, "Central Warehouse");
        AddNotification(
            SystemRoles.WarehouseStaff,
            $"New Shift Task ({code})",
            entity.Title,
            tone,
            "✓",
            "#2563eb",
            "home"
        );
        await db.SaveChangesAsync(ct);
        return WarehouseDtoMapper.ToDto(entity);
    }

    public async Task ToggleStaffTaskAsync(string taskCode, string actor, CancellationToken ct, string role)
    {
        var manager = role == SystemRoles.WarehouseManager;
        var task = await VisibleStaffTasks(manager, manager ? [] : await AssignmentKeysAsync(actor, ct))
            .SingleOrDefaultAsync(t => t.WarehouseCode == DefaultWarehouseCode && t.TaskCode == taskCode, ct)
            ?? throw new WarehouseNotFoundException($"Staff task '{taskCode}' was not found.");

        task.Status = task.Status == "Completed" ? "In Progress" : "Completed";
        task.Tone = task.Status == "Completed" ? "green" : "blue";
        task.UpdatedAtUtc = DateTimeOffset.UtcNow;
        task.Version++;
        AddAudit("Task", taskCode, $"Staff task '{task.Title}' marked as {task.Status}.", actor, "Central Warehouse");
        await db.SaveChangesAsync(ct);
    }

    public async Task<RelocationTaskDto> CreateRelocationTaskAsync(
        CreateRelocationTaskInput input,
        string actor,
        CancellationToken ct
    )
    {
        var normalizedSku = input.Sku.Trim().ToUpperInvariant();
        var stock = await db
            .WarehouseStockItems.Include(i => i.Zone)
            .SingleOrDefaultAsync(i => i.WarehouseCode == DefaultWarehouseCode && i.NormalizedSku == normalizedSku, ct)
            ?? throw new WarehouseValidationException(nameof(input.Sku), $"Warehouse SKU '{input.Sku}' was not found.");
        RequireState(
            input.Qty > 0 && input.Qty <= stock.StockQty,
            "Relocation quantity must be between 1 and available stock."
        );

        var locCode = input.DestLocationCode.Trim().ToUpperInvariant();
        var shelf = await db
            .WarehouseShelfLocations.Include(s => s.Zone)
            .SingleOrDefaultAsync(
                s => s.WarehouseCode == DefaultWarehouseCode && s.NormalizedLocationCode == locCode,
                ct
            )
            ?? throw new WarehouseValidationException(
                nameof(input.DestLocationCode),
                $"Shelf location '{input.DestLocationCode}' was not found."
            );
        RequireState(shelf.Status != WarehouseShelfRules.Unavailable, "Destination shelf is currently unavailable.");

        var assignee = await ResolveAssigneeAsync(input.AssignedStaff, ct);
        var tone = input.PriorityTone.Trim().ToLowerInvariant() is "amber" or "blue"
            ? input.PriorityTone.Trim().ToLowerInvariant()
            : "blue";
        var code = $"REL-{Guid.NewGuid().ToString("N")[..8].ToUpperInvariant()}";
        var source = $"{stock.Zone.Code} / {stock.Bin}";
        var dest = $"{shelf.Zone.Code} / {shelf.LocationCode}";
        var title = string.IsNullOrWhiteSpace(input.Title)
            ? $"Move {stock.Name} to {shelf.LocationCode}"
            : input.Title.Trim();

        var entity = new WarehouseRelocationTask
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            TaskCode = code,
            Sku = stock.Sku,
            ProductName = stock.Name,
            Title = Limit(title, WarehouseLimits.RelocationTitleLength),
            SourceLocation = source,
            DestLocation = dest,
            Quantity = input.Qty,
            BatchNumber = stock.BatchNumber,
            Status = stock.StaffStorageStatus == "Awaiting Putaway" ? "Putaway assigned" : "Relocation requested",
            PriorityTone = tone,
            AssignedStaff = assignee,
            CreatedAtUtc = DateTimeOffset.UtcNow,
        };
        db.WarehouseRelocationTasks.Add(entity);
        AddAudit(
            "Relocation",
            code,
            $"Assigned {assignee} to move {input.Qty}x {stock.Sku} from {source} to {dest}.",
            actor,
            dest
        );
        AddNotification(
            SystemRoles.WarehouseStaff,
            $"Relocation Task ({code})",
            $"{stock.Name} -> {dest}",
            tone,
            "⇄",
            "#2563eb",
            "locations"
        );
        await db.SaveChangesAsync(ct);

        return WarehouseDtoMapper.ToDto(entity);
    }

    public async Task ConfirmRelocationAsync(string taskCode, string actor, CancellationToken ct, string role)
    {
        var task = await db.WarehouseRelocationTasks.SingleOrDefaultAsync(
            t => t.WarehouseCode == DefaultWarehouseCode && t.TaskCode == taskCode,
            ct
        ) ?? throw new WarehouseNotFoundException($"Relocation task '{taskCode}' was not found.");
        await EnsureAssignedAsync(task.AssignedStaff, actor, role, ct);
        RequireState(task.Status is "Relocation requested" or "Putaway assigned", "This move is already complete.");

        var stock = await db.WarehouseStockItems.SingleOrDefaultAsync(
            s => s.WarehouseCode == DefaultWarehouseCode && s.Sku == task.Sku,
            ct
        ) ?? throw new WarehouseNotFoundException("The stock item for this move was not found.");
        var parts = task.DestLocation.Split(
            '/',
            StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries
        );
        RequireState(
            parts.Length >= 2
                && task.Quantity > 0
                && task.Quantity <= stock.StockQty
                && (string.IsNullOrWhiteSpace(task.BatchNumber) || task.BatchNumber == stock.BatchNumber),
            "Check the move destination, available quantity and batch with your manager."
        );

        task.Status = "Completed";
        task.Version++;
        AddAudit(
            "Relocation",
            taskCode,
            $"Confirmed physical move of {task.Quantity}x {task.Sku} to {task.DestLocation}.",
            actor,
            task.DestLocation
        );
        // Same scoped context. Save the task, stock, shelves and audit trail together.
        await workspaceService.UpdateStockAsync(
            task.Sku,
            new UpdateWarehouseStockRequest
            {
                StockQty = stock.StockQty,
                Version = stock.Version,
                Bin = parts[^1],
                ZoneCode = parts[0],
                StaffStorageStatus = "Stored",
                Reason = $"Confirmed move {taskCode}",
            },
            actor,
            ct,
            staffOperation: true
        );
    }
}
