using Aurevix.Api.Data;
using Aurevix.Api.Modules.Purchasing.Orders.Contracts;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Purchasing.Orders;

/// <summary>Read-only Purchasing projection of Warehouse-owned receipts for the caller's orders.</summary>
public sealed class PurchasingWarehouseReceiptService(ApplicationDbContext database)
{
    public async Task<IReadOnlyList<PurchasingWarehouseReceiptResponse>> GetOwnedReceiptsAsync(
        string userId,
        CancellationToken cancellationToken
    )
    {
        var ownedOrders = await database
            .PurchaseOrders.AsNoTracking()
            .Where(order => order.CreatedByUserId == userId)
            .Select(order => new { order.Id, order.Reference })
            .ToListAsync(cancellationToken);
        var referencesById = ownedOrders.ToDictionary(order => order.Id, order => order.Reference);
        var ownedOrderIds = ownedOrders.Select(order => order.Id).ToArray();

        var receipts = await database
            .WarehouseGoodsReceipts.AsNoTracking()
            .Include(receipt => receipt.Lines)
            .Where(receipt => receipt.PurchaseOrderId.HasValue && ownedOrderIds.Contains(receipt.PurchaseOrderId.Value))
            .ToListAsync(cancellationToken);

        return receipts
            .OrderByDescending(receipt => receipt.ReceivedAtUtc)
            .Select(receipt => new PurchasingWarehouseReceiptResponse(
                receipt.Id,
                receipt.PurchaseOrderId!.Value,
                referencesById[receipt.PurchaseOrderId.Value],
                receipt.ReceiptCode,
                receipt.SupplierName,
                receipt.Status,
                receipt.ReceivedAtUtc,
                receipt.ReceivedBy,
                receipt
                    .Lines.OrderBy(line => line.Sku)
                    .Select(line => new PurchasingWarehouseReceiptLineResponse(
                        line.Sku,
                        line.ProductName,
                        line.OrderedQty,
                        line.ReceivedQty
                    ))
                    .ToArray()
            ))
            .ToArray();
    }
}
