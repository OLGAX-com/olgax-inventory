using Aurevix.Api.Auth;
using Aurevix.Api.Modules.Purchasing.Notifications;
using Aurevix.Api.Shared.Email;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Supplier;

public sealed partial class SupplierPortalService
{
    public async Task<SupplierOrder?> ReleaseAsync(string buyerId, Guid id, ReleaseInput input, CancellationToken ct)
    {
        var revision = await db
            .PurchaseOrderRevisions.Include(r => r.Lines)
            .SingleOrDefaultAsync(
                r =>
                    r.PurchaseOrderId == id
                    && r.CreatedByUserId == buyerId
                    && r.PurchaseOrder!.CreatedByUserId == buyerId
                    && r.Revision == input.Revision
                    && r.Revision == r.PurchaseOrder.Revision,
                ct
            );
        if (
            revision == null
            || !Guid.TryParse(revision.WarehouseId, out var locationId)
            || await db.SupplierOrders.AnyAsync(x => x.PurchaseOrderId == id, ct)
            || await db.WarehouseGoodsReceipts.AnyAsync(r => r.PurchaseOrderId == id, ct)
        )
            return null;
        var warehouse = await db.Locations.SingleOrDefaultAsync(
            l => l.Id == locationId && l.Type == "Warehouse" && l.Status == "Active",
            ct
        );
        var supplier = await directory
            .Users(SystemRoles.Supplier)
            .SingleOrDefaultAsync(u => u.Id == revision.SupplierId, ct);
        var lines = revision.Lines.OrderBy(l => l.LineNumber).ToArray();
        if (
            warehouse == null
            || supplier == null
            || supplier.UserName != revision.SupplierNameSnapshot
            || lines.Length != input.UnitPrices.Length
            || lines.Select(l => l.ProductId).Distinct().Count() != lines.Length
            || input.UnitPrices.Any(p => !SupplierLimits.IsValidPrice(p))
        )
            return null;
        var productIds = new Guid[lines.Length];
        for (var index = 0; index < lines.Length; index++)
            if (!Guid.TryParse(lines[index].ProductId, out productIds[index]))
                return null;
        var products = await db
            .ProductSkus.Where(s =>
                productIds.Contains(s.Id)
                && db.Products.Any(p => p.Id == s.ProductId && p.Status == "Active" && p.BaseUnit.Status == "Active")
            )
            .ToListAsync(ct);
        if (
            lines
                .Where(
                    (line, index) =>
                        !products.Any(product =>
                            product.Id == productIds[index] && product.Sku == line.ProductCodeSnapshot
                        )
                )
                .Any()
        )
            return null;
        var order = new SupplierOrder
        {
            PurchaseOrderId = id,
            RevisionId = revision.Id,
            BuyerId = buyerId,
            SupplierId = supplier.Id,
            WarehouseCode = warehouse.Code,
            IssuedAt = Now,
            Prices = lines
                .Select((l, i) => new SupplierOrderPrice { RevisionLineId = l.Id, UnitPrice = input.UnitPrices[i] })
                .ToList(),
        };
        db.SupplierOrders.Add(order);
        var supplierEvent = RecordEvent(
            order.SupplierId,
            buyerId,
            true,
            "Purchase order",
            revision.Reference,
            order.Response,
            "New purchase order for " + warehouse.Name
        );
        await emailOutbox.EnqueueSupplierAsync(supplierEvent, PurchasingEmailEventType.PurchaseOrderIssued, ct);
        return order;
    }
}
