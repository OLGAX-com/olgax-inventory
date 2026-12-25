using Aurevix.Api.Auth;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse;

public sealed partial class WarehouseWorkflowService
{
    public async Task UpdatePickingTaskAsync(
        string taskCode,
        string action,
        string? staffName,
        int? pickedQty,
        string? note,
        string actor,
        CancellationToken ct,
        string role,
        string? barcode = null
    )
    {
        var task = await db.WarehousePickingTasks.SingleOrDefaultAsync(
            t => t.WarehouseCode == DefaultWarehouseCode && t.TaskCode == taskCode,
            ct
        ) ?? throw new WarehouseNotFoundException($"Picking task '{taskCode}' was not found.");
        await EnsureAssignedAsync(task.AssignedStaff, actor, role, ct);

        RequireState(
            WarehousePickingRules.IsAllowed(action, task),
            "The task is not at the required stage. Refresh and review its status."
        );
        switch (action)
        {
            case "assign":
                task.AssignedStaff = await ResolveAssigneeAsync(staffName!, ct);
                break;
            case "start":
                task.Status = "In Progress";
                break;
            case "confirm_qty":
                ConfirmQuantity(task, pickedQty ?? 0, barcode, role);
                break;
            case "discrepancy":
                task.Status = "Discrepancy";
                task.DiscrepancyNote = note?.Trim();
                break;
            case "verify":
                // The quantity is already confirmed. Checking it again does not move the task.
                break;
            case "start_packing":
                task.Status = "Packing";
                break;
            case "complete_packing":
                task.Status = "Packed";
                task.PackingSlipId ??= $"PSL-{Guid.NewGuid().ToString("N")[..16]}";
                break;
            case "ready_dispatch":
                task.Status = "Ready for Dispatch";
                break;
            case "complete":
                task.Status = "Completed";
                await DispatchFinishedRequestAsync(task, ct);
                break;
            default:
                throw new WarehouseValidationException("action", "Unsupported picking task action.");
        }

        task.UpdatedAtUtc = DateTimeOffset.UtcNow;
        task.Version++;
        AddAudit(
            "Dispatch",
            taskCode,
            $"Picking task {taskCode} updated ({action} -> {task.Status}).",
            actor,
            task.StorageLocation
        );
        await db.SaveChangesAsync(ct);
    }

    /// <summary>The quantity is the total picked so far, so it can only grow up to the approved quantity.</summary>
    private static void ConfirmQuantity(WarehousePickingTask task, int quantity, string? barcode, string role)
    {
        if (role == SystemRoles.WarehouseStaff || barcode is not null)
            RequireState(
                !string.IsNullOrWhiteSpace(task.Barcode) && barcode?.Trim() == task.Barcode,
                "Scan the barcode assigned to this picking task."
            );
        RequireState(
            quantity > task.PickedQty && quantity <= task.ApprovedQty,
            "Check the remaining quantity before confirming."
        );
        RequireState(
            !DateOnly.TryParse(task.ExpiryDate, out var expiry) || expiry >= DateOnly.FromDateTime(DateTime.UtcNow),
            "This batch has expired. Report a discrepancy."
        );
        task.PickedQty = quantity;
        task.RemainingQty = Math.Max(0, task.ApprovedQty - quantity);
        task.Progress = task.ApprovedQty > 0 ? (int)Math.Round(quantity * 100.0 / task.ApprovedQty) : 100;
        task.Status = task.RemainingQty == 0 ? "Picked" : "In Progress";
    }

    /// <summary>The request leaves the warehouse when its last picking task is complete.</summary>
    private async Task DispatchFinishedRequestAsync(WarehousePickingTask task, CancellationToken ct)
    {
        var req = await db.WarehouseBranchRequests.SingleOrDefaultAsync(
            r => r.WarehouseCode == DefaultWarehouseCode && r.RequestCode == task.RequestCode,
            ct
        );
        if (req is null || req.Status != "Approved")
            throw new WarehouseValidationException("request", "An approved request is required.");
        // Serialize concurrent line completions with the existing request concurrency token.
        req.Version++;
        if (
            !await db.WarehousePickingTasks.AnyAsync(
                other =>
                    other.WarehouseCode == DefaultWarehouseCode
                    && other.RequestCode == task.RequestCode
                    && other.Id != task.Id
                    && other.Status != "Completed",
                ct
            )
        )
        {
            req.Status = "Dispatched";
            await SyncLinkedBranchEntriesAsync(req, "Dispatched", creditBranchStock: true, ct);
        }
    }
}
