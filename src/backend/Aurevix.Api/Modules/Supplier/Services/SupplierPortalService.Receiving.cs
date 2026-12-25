using Aurevix.Api.Modules.Purchasing.Notifications;
using Aurevix.Api.Modules.Warehouse;
using Aurevix.Api.Modules.Warehouse.Contracts;
using Aurevix.Api.Shared.Email;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Supplier;

public sealed partial class SupplierPortalService
{
    // Called from the existing role-authorized warehouse endpoint. The warehouse
    // service saves the receipt, stock, notification and order version together.
    public async Task<string?> ReceivingSiteAsync(ReceiveInboundGoodsInput input, string actorId, CancellationToken ct)
    {
        var order = await Orders.SingleOrDefaultAsync(o => o.Revision.Reference == input.LinkedReference.Trim(), ct);
        if (order == null)
            return null;
        if (
            !await db.UserLocationAssignments.AnyAsync(
                a =>
                    a.UserId == actorId
                    && db.Locations.Any(l =>
                        l.Id == a.LocationId
                        && l.Code == order.WarehouseCode
                        && l.Type == "Warehouse"
                        && l.Status == "Active"
                    ),
                ct
            )
        )
            throw new UnauthorizedAccessException();
        var view = (await ViewsAsync([order], ct)).Single();
        if (
            order.Response != SupplierOrderRules.Accepted
            || input.Lines.Count == 0
            || input.Lines.Select(l => l.Sku.Trim()).Distinct(StringComparer.OrdinalIgnoreCase).Count()
                != input.Lines.Count
        )
            throw new WarehouseValidationException(
                nameof(input.Lines),
                "Receive only accepted orders with distinct SKUs."
            );
        foreach (var line in input.Lines)
        {
            var expected = view.Lines.SingleOrDefault(l =>
                string.Equals(l.Sku, line.Sku.Trim(), StringComparison.OrdinalIgnoreCase)
            );
            if (expected == null || line.ReceivedQty <= 0 || line.ReceivedQty > expected.Quantity - expected.Received)
                throw new WarehouseValidationException(
                    nameof(input.Lines),
                    "Check the SKU and outstanding quantity on the issued order."
                );
            line.OrderedQty = (int)(expected.Quantity - expected.Received);
            line.ProductName = expected.Product;
        }
        input.SupplierName = view.Supplier;
        order.Version++;
        var complete = view.Lines.All(expected =>
            expected.Received
                + input
                    .Lines.Where(line =>
                        string.Equals(line.Sku.Trim(), expected.Sku, StringComparison.OrdinalIgnoreCase)
                    )
                    .Sum(line => line.ReceivedQty)
            >= expected.Quantity
        );
        var receiptStatus = complete ? "Received" : "Partially Received";
        var supplierEvent = RecordEvent(
            order.SupplierId,
            order.BuyerId,
            true,
            "Warehouse receipt",
            view.Reference,
            receiptStatus,
            $"Warehouse received {input.Lines.Sum(l => l.ReceivedQty)} units."
        );
        await emailOutbox.EnqueuePurchasingManagerAsync(
            supplierEvent,
            EmailNotificationPreference.DeliveryUpdates,
            PurchasingEmailEventType.GoodsReceiptRecorded,
            ct
        );
        return order.WarehouseCode;
    }
}
