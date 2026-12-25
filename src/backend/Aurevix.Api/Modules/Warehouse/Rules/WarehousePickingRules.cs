using Aurevix.Api.Modules.Warehouse.Domain;

namespace Aurevix.Api.Modules.Warehouse;

/// <summary>
/// The order of the picking work:
/// Pending → In Progress → Picked → Packing → Packed → Ready for Dispatch → Completed.
/// </summary>
public static class WarehousePickingRules
{
    /// <summary>Whether the task has reached the stage that this action needs.</summary>
    public static bool IsAllowed(string action, WarehousePickingTask task) =>
        action switch
        {
            "assign" => task.Status is not ("Completed" or "Ready for Dispatch"),
            "start" => task.Status is "Pending" or "Discrepancy",
            "confirm_qty" or "discrepancy" => task.Status is "Pending" or "In Progress",
            "verify" or "start_packing" => task.Status == "Picked" && task.PickedQty == task.ApprovedQty,
            "complete_packing" => task.Status == "Packing",
            "ready_dispatch" => task.Status == "Packed",
            "complete" => task.Status == "Ready for Dispatch",
            _ => false,
        };
}
