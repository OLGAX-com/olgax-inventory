using Aurevix.Api.Modules.Warehouse;
using Aurevix.Api.Modules.Warehouse.Domain;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class WarehousePickingRulesTests
{
    [Theory]
    [InlineData("start", "Pending", true)]
    [InlineData("start", "Discrepancy", true)]
    [InlineData("start", "Picked", false)]
    [InlineData("confirm_qty", "In Progress", true)]
    [InlineData("confirm_qty", "Picked", false)]
    [InlineData("discrepancy", "Pending", true)]
    [InlineData("discrepancy", "Completed", false)]
    [InlineData("start_packing", "Picked", true)]
    [InlineData("start_packing", "In Progress", false)]
    [InlineData("complete_packing", "Packing", true)]
    [InlineData("complete_packing", "Picked", false)]
    [InlineData("ready_dispatch", "Packed", true)]
    [InlineData("ready_dispatch", "Packing", false)]
    [InlineData("complete", "Ready for Dispatch", true)]
    [InlineData("complete", "Packed", false)]
    [InlineData("assign", "Packed", true)]
    [InlineData("assign", "Ready for Dispatch", false)]
    [InlineData("assign", "Completed", false)]
    [InlineData("unknown", "Pending", false)]
    public void Each_action_needs_the_right_stage(string action, string status, bool allowed)
    {
        var task = new WarehousePickingTask
        {
            Status = status,
            ApprovedQty = 5,
            PickedQty = 5,
        };

        Assert.Equal(allowed, WarehousePickingRules.IsAllowed(action, task));
    }

    [Theory]
    [InlineData("verify")]
    [InlineData("start_packing")]
    public void Packing_waits_until_the_full_quantity_is_picked(string action)
    {
        var task = new WarehousePickingTask
        {
            Status = "Picked",
            ApprovedQty = 5,
            PickedQty = 4,
        };

        Assert.False(WarehousePickingRules.IsAllowed(action, task));
    }
}
