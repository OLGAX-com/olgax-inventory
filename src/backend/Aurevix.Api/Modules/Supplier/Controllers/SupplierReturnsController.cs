using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Supplier;

/// <summary>The warehouse reports damaged or expired goods of a received supplier order.</summary>
public sealed class SupplierReturnsController(ApplicationDbContext db, SupplierPortalService portal)
    : SupplierPortalControllerBase(db)
{
    [HttpGet("~/api/warehouse/supplier-returns/receipts"), Authorize(Roles = SystemRoles.WarehouseManager)]
    public async Task<IActionResult> ReturnableLines(CancellationToken ct)
    {
        var sites =
            from a in Db.UserLocationAssignments
            join l in Db.Locations on a.LocationId equals l.Id
            where a.UserId == Actor && l.Type == "Warehouse" && l.Status == "Active"
            select l.Code;
        var rows = await (
            from line in Db.WarehouseGoodsReceiptLines.AsNoTracking()
            join order in Db.SupplierOrders on line.GoodsReceipt.PurchaseOrderId equals order.PurchaseOrderId
            where sites.Contains(order.WarehouseCode) && line.GoodsReceipt.WarehouseCode == order.WarehouseCode
            select new
            {
                receiptLineId = line.Id,
                line.GoodsReceipt.ReceiptCode,
                order.Revision.Reference,
                line.Sku,
                line.ProductName,
                line.ReceivedQty,
                remaining = line.ReceivedQty
                    - Db.SupplierReturns.Where(r => r.ReceiptLineId == line.Id).Sum(r => r.Quantity),
            }
        )
            .Where(x => x.remaining > 0)
            .ToListAsync(ct);
        return Ok(rows);
    }

    [HttpPost("~/api/warehouse/supplier-returns"), Authorize(Roles = SystemRoles.WarehouseManager)]
    public async Task<IActionResult> ReportReturn(ReturnInput input, CancellationToken ct)
    {
        if (input.Reason is not ("Damaged" or "Expired"))
            return BadRequest(new { message = "Choose Damaged or Expired." });
        var line = await Db
            .WarehouseGoodsReceiptLines.Include(l => l.GoodsReceipt)
            .SingleOrDefaultAsync(l => l.Id == input.ReceiptLineId, ct);
        if (line?.GoodsReceipt.PurchaseOrderId == null)
            return NotFound();
        var receipt = line.GoodsReceipt;
        if (
            !await Db.UserLocationAssignments.AnyAsync(
                a =>
                    a.UserId == Actor
                    && Db.Locations.Any(l =>
                        l.Id == a.LocationId
                        && l.Code == receipt.WarehouseCode
                        && l.Type == "Warehouse"
                        && l.Status == "Active"
                    ),
                ct
            )
        )
            return Forbid();
        var order = await portal.Orders.SingleOrDefaultAsync(
            o => o.PurchaseOrderId == receipt.PurchaseOrderId && o.WarehouseCode == receipt.WarehouseCode,
            ct
        );
        if (
            order == null
            || order.IssuedAt > receipt.ReceivedAtUtc
            || !order.Revision.Lines.Any(l =>
                string.Equals(l.ProductCodeSnapshot, line.Sku, StringComparison.OrdinalIgnoreCase)
            )
        )
            return NotFound();
        var returnedBefore = await Db
            .SupplierReturns.Where(x => x.ReceiptLineId == line.Id)
            .SumAsync(x => x.Quantity, ct);
        if (input.Quantity > line.ReceivedQty - returnedBefore)
            return BadRequest(new { message = "The quantity is larger than the received stock that is left." });
        Db.SupplierReturns.Add(
            new SupplierReturn
            {
                ReceiptLineId = line.Id,
                Quantity = input.Quantity,
                Reason = input.Reason,
                Note = input.Note.Trim(),
                ReportedById = Actor,
                CreatedAt = portal.Now,
                OrderId = order.PurchaseOrderId,
            }
        );
        order.Version++;
        portal.RecordEvent(
            order.SupplierId,
            order.BuyerId,
            true,
            "Warehouse return",
            order.Revision.Reference,
            input.Reason,
            $"{line.Sku} × {input.Quantity}. {input.Note.Trim()}"
        );
        return await Save(ct);
    }
}
