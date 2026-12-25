using Aurevix.Api.Data;
using Aurevix.Api.Modules.Purchasing.Notifications;
using Aurevix.Api.Shared.Email;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Supplier;

/// <summary>The buyer releases an order. The supplier answers it, ships it and sends an invoice.</summary>
public sealed class SupplierOrdersController(
    ApplicationDbContext db,
    SupplierPortalService portal,
    PurchasingEmailOutboxService emailOutbox
) : SupplierPortalControllerBase(db)
{
    [HttpPost(Purchasing + "/orders/{id:guid}/release"), Authorize(Roles = Buyer)]
    public async Task<IActionResult> Release(Guid id, ReleaseInput input, CancellationToken ct)
    {
        await using var transaction = await Db.Database.BeginTransactionAsync(ct);
        // Lock the order row. The buyer cannot change the draft while it is being sent.
        if (Db.Database.IsNpgsql())
            await Db.Database.ExecuteSqlInterpolatedAsync(
                $"SELECT 1 FROM \"PurchaseOrders\" WHERE \"Id\" = {id} AND \"CreatedByUserId\" = {Actor} FOR UPDATE",
                ct
            );
        if (await portal.ReleaseAsync(Actor, id, input, ct) == null)
            return BadRequest(
                new
                {
                    message = "Choose your latest unpublished draft with active real references and positive LKR prices.",
                }
            );
        await Db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return NoContent();
    }

    [HttpPost("orders/{id:guid}/response"), Authorize(Roles = Seller)]
    public Task<IActionResult> Respond(Guid id, DecisionInput input, CancellationToken ct) =>
        Update(id, input, false, ct);

    [HttpPost("orders/{id:guid}/shipment"), Authorize(Roles = Seller)]
    public Task<IActionResult> Ship(Guid id, DecisionInput input, CancellationToken ct) => Update(id, input, true, ct);

    [HttpPost("orders/{id:guid}/delivery-note"), Authorize(Roles = Seller)]
    public async Task<IActionResult> DeliveryNote(Guid id, DeliveryNoteInput input, CancellationToken ct)
    {
        var order = await FindOwnOrderAsync(id, ct);
        if (order == null)
            return NotFound();
        var view = (await portal.ViewsAsync([order], ct)).Single();
        if (order.Version != input.Version)
            return Stale();
        if (order.Response != SupplierOrderRules.Accepted || view.Receipts.Length > 0)
            return Conflict(new { message = "A delivery note is unavailable for this order." });

        var lines = input.Lines;
        if (
            lines.Length == 0
            || lines.Select(x => x.Sku.Trim()).Distinct(StringComparer.OrdinalIgnoreCase).Count() != lines.Length
        )
            return BadRequest(new { message = "Add each purchase order line at most once." });
        var orderLines = order.Revision.Lines.ToDictionary(
            x => x.ProductCodeSnapshot,
            StringComparer.OrdinalIgnoreCase
        );
        var priorQuantities = await Db
            .SupplierDeliveryNoteLines.Where(x => x.DeliveryNote.PurchaseOrderId == id)
            .GroupBy(x => x.RevisionLineId)
            .Select(group => new { RevisionLineId = group.Key, Quantity = group.Sum(x => x.Quantity) })
            .ToDictionaryAsync(x => x.RevisionLineId, x => x.Quantity, ct);
        if (
            lines.Any(x =>
                string.IsNullOrWhiteSpace(x.Sku)
                || x.Quantity < 1
                || !orderLines.ContainsKey(x.Sku.Trim())
                || x.Quantity
                    > orderLines[x.Sku.Trim()].Quantity - priorQuantities.GetValueOrDefault(orderLines[x.Sku.Trim()].Id)
            )
        )
            return BadRequest(
                new { message = "Delivery quantities must be positive and cannot exceed the issued order quantities." }
            );

        var noteId = Guid.NewGuid();
        var document = new SupplierDeliveryNote
        {
            Id = noteId,
            PurchaseOrderId = order.PurchaseOrderId,
            Reference = $"DN-{noteId:N}".ToUpperInvariant(),
            IssuedAt = portal.Now,
            SupplierName = view.Supplier,
            WarehouseName = view.Warehouse,
            Lines = lines
                .Select(line =>
                {
                    var poLine = orderLines[line.Sku.Trim()];
                    return new SupplierDeliveryNoteLine
                    {
                        RevisionLineId = poLine.Id,
                        Sku = poLine.ProductCodeSnapshot,
                        ProductName = poLine.ProductNameSnapshot,
                        Unit = poLine.UnitSnapshot,
                        Quantity = line.Quantity,
                    };
                })
                .ToList(),
        };
        Db.SupplierDeliveryNotes.Add(document);
        order.Version++;
        portal.RecordEvent(
            order.SupplierId,
            order.BuyerId,
            false,
            "Delivery note",
            view.Reference,
            document.Reference,
            $"Supplier delivery note {document.Reference} issued."
        );
        await Db.SaveChangesAsync(ct);
        return Ok(
            new DeliveryNoteView(
                document.Id,
                document.Reference,
                view.Reference,
                document.IssuedAt,
                document.SupplierName,
                document.WarehouseName,
                document.Lines.Select(x => new DeliveryNoteLineView(x.Sku, x.ProductName, x.Unit, x.Quantity)).ToArray()
            )
        );
    }

    private async Task<IActionResult> Update(Guid id, DecisionInput input, bool shipping, CancellationToken ct)
    {
        var order = await FindOwnOrderAsync(id, ct);
        if (order == null)
            return NotFound();
        if (order.Version != input.Version)
            return Stale();
        var view = (await portal.ViewsAsync([order], ct)).Single();
        if (!(shipping ? view.Shipments : view.Responses).Contains(input.Status))
            return BadRequest(new { message = "That status is unavailable for this order." });
        if (shipping)
            order.Shipment = input.Status;
        else
            order.Response = input.Status;
        order.Note = input.Note.Trim();
        order.Version++;
        var supplierEvent = portal.RecordEvent(
            Actor,
            order.BuyerId,
            false,
            shipping ? "Delivery" : "Purchase order",
            view.Reference,
            input.Status,
            order.Note
        );
        await emailOutbox.EnqueuePurchasingManagerAsync(
            supplierEvent,
            shipping ? EmailNotificationPreference.DeliveryUpdates : EmailNotificationPreference.SupplierResponses,
            shipping
                ? PurchasingEmailEventType.SupplierShipmentUpdated
                : PurchasingEmailEventType.SupplierResponseUpdated,
            ct
        );
        return await Save(ct);
    }

    [HttpPost("orders/{id:guid}/invoice"), Authorize(Roles = Seller)]
    public async Task<IActionResult> Invoice(Guid id, InvoiceInput input, CancellationToken ct)
    {
        var order = await FindOwnOrderAsync(id, ct);
        if (order == null)
            return NotFound();
        var view = (await portal.ViewsAsync([order], ct)).Single();
        if (input.Version != order.Version || !view.CanInvoice)
            return Stale();
        order.InvoicedAt = portal.Now;
        order.Version++;
        var supplierEvent = portal.RecordEvent(
            Actor,
            order.BuyerId,
            false,
            "Invoice",
            view.Reference,
            "Issued",
            $"Invoice for {view.Reference}"
        );
        await emailOutbox.EnqueuePurchasingManagerAsync(
            supplierEvent,
            EmailNotificationPreference.InvoiceUpdates,
            PurchasingEmailEventType.SupplierInvoiceIssued,
            ct
        );
        return await Save(ct);
    }

    private Task<SupplierOrder?> FindOwnOrderAsync(Guid id, CancellationToken ct) =>
        portal.Orders.SingleOrDefaultAsync(o => o.SupplierId == Actor && o.PurchaseOrderId == id, ct);
}
