using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Supplier;

public sealed partial class SupplierPortalService
{
    public async Task<PortalOrder[]> ViewsAsync(List<SupplierOrder> orders, CancellationToken ct)
    {
        if (orders.Count == 0)
            return [];
        var ids = orders.Select(x => x.PurchaseOrderId).ToArray();
        var receipts = await db
            .WarehouseGoodsReceipts.AsNoTracking()
            .Include(r => r.Lines)
            .Where(r => r.PurchaseOrderId.HasValue && ids.Contains(r.PurchaseOrderId.Value))
            .ToListAsync(ct);
        var returned = await db.SupplierReturns.AsNoTracking().Where(r => ids.Contains(r.OrderId)).ToListAsync(ct);
        var notes = await db
            .SupplierDeliveryNotes.AsNoTracking()
            .Include(x => x.Lines)
            .Where(x => ids.Contains(x.PurchaseOrderId))
            .ToListAsync(ct);
        return orders.Select(order => ToView(order, receipts, returned, notes)).ToArray();
    }

    /// <summary>One order with its issued prices, receipts, returns and delivery notes.</summary>
    private static PortalOrder ToView(
        SupplierOrder o,
        List<WarehouseGoodsReceipt> receipts,
        List<SupplierReturn> returned,
        List<SupplierDeliveryNote> notes
    )
    {
        var revision = o.Revision;
        var items = revision.Lines.OrderBy(x => x.LineNumber).ToList();
        // An order can be issued again after a change. Receipts of the old version do not count.
        var detail = receipts
            .Where(r =>
                r.PurchaseOrderId == o.PurchaseOrderId
                && r.WarehouseCode == o.WarehouseCode
                && r.ReceivedAtUtc >= o.IssuedAt
            )
            .SelectMany(r =>
                r.Lines.Where(l =>
                        items.Any(i => string.Equals(i.ProductCodeSnapshot, l.Sku, StringComparison.OrdinalIgnoreCase))
                    )
                    .Select(l => (Receipt: r, Line: l))
            )
            .ToList();
        var lines = items
            .Select(i => new PortalLine(
                i.ProductCodeSnapshot,
                i.ProductNameSnapshot,
                i.UnitSnapshot,
                i.Quantity,
                o.Prices.Single(p => p.RevisionLineId == i.Id).UnitPrice,
                detail
                    .Where(d => string.Equals(d.Line.Sku, i.ProductCodeSnapshot, StringComparison.OrdinalIgnoreCase))
                    .Sum(d => (long)d.Line.ReceivedQty)
            ))
            .ToArray();
        var deliveries = detail
            .Select(d => new ReceiptView(
                d.Receipt.ReceiptCode,
                d.Receipt.ReceivedAtUtc,
                d.Line.Sku,
                d.Line.ProductName,
                d.Line.ReceivedQty,
                d.Receipt.Status
            ))
            .ToArray();
        var returns = (
            from r in returned
            where r.OrderId == o.PurchaseOrderId
            join d in detail on r.ReceiptLineId equals d.Line.Id
            select new ReturnView(
                r.Id,
                d.Line.ProductName,
                d.Line.Sku,
                d.Receipt.ReceiptCode,
                r.Quantity,
                r.Reason,
                r.Note,
                r.CreatedAt
            )
        ).ToArray();
        var received = lines.Length > 0 && lines.All(x => x.Received == x.Quantity);
        var deliveryNotes = notes
            .Where(x => x.PurchaseOrderId == o.PurchaseOrderId)
            .OrderBy(x => x.IssuedAt)
            .Select(document => new DeliveryNoteView(
                document.Id,
                document.Reference,
                revision.Reference,
                document.IssuedAt,
                document.SupplierName,
                document.WarehouseName,
                document
                    .Lines.OrderBy(x => x.Sku)
                    .Select(x => new DeliveryNoteLineView(x.Sku, x.ProductName, x.Unit, x.Quantity))
                    .ToArray()
            ))
            .ToArray();
        return new PortalOrder(
            o.PurchaseOrderId,
            revision.Reference,
            revision.SupplierNameSnapshot,
            revision.WarehouseNameSnapshot,
            revision.ExpectedDeliveryDate,
            o.IssuedAt,
            o.Response,
            o.Shipment,
            o.Note,
            o.Version,
            lines,
            deliveries,
            returns,
            received,
            o.InvoicedAt,
            lines.Sum(x => x.UnitPrice * x.Quantity),
            SupplierOrderRules.NextResponses(o.Response, o.Shipment, detail.Count > 0),
            SupplierOrderRules.NextShipments(o.Response, o.Shipment, detail.Count > 0),
            SupplierOrderRules.CanInvoice(o.Response, received, returns.Length, o.InvoicedAt),
            deliveryNotes
        );
    }
}
