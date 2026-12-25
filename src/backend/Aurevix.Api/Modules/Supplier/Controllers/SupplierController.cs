using System.Security.Claims;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Purchasing.Notifications;
using Aurevix.Api.Shared.Email;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Supplier;

[ApiController, Authorize, ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[Route("api/supplier")]
public sealed class SupplierController(
    ApplicationDbContext db,
    SupplierDirectory directory,
    SupplierPortalService portal,
    PurchasingEmailOutboxService emailOutbox
) : ControllerBase
{
    private string Actor => User.FindFirstValue(ClaimTypes.NameIdentifier)!;
    private const string Buyer = "PurchasingManager";
    private const string Seller = "Supplier";
    private const string Purchasing = "~/api/purchasing/supplier-portal";

    private IActionResult Stale() =>
        Conflict(new { message = "The record has changed. Refresh the workspace and try again." });

    private async Task<IActionResult> Save(CancellationToken ct)
    {
        try
        {
            // EF commits the business update and its notification together.
            await db.SaveChangesAsync(ct);
            return NoContent();
        }
        catch (DbUpdateConcurrencyException)
        {
            return Stale();
        }
        catch (DbUpdateException e) when (e.InnerException is Npgsql.PostgresException { SqlState: "23505" })
        {
            return Stale();
        }
    }

    [HttpGet("workspace"), Authorize(Roles = Seller)]
    public async Task<IActionResult> Workspace(CancellationToken ct) =>
        Ok(await portal.WorkspaceAsync(Actor, false, ct));

    [HttpGet(Purchasing), Authorize(Roles = Buyer)]
    public async Task<IActionResult> BuyerInbox(CancellationToken ct) =>
        Ok(await portal.WorkspaceAsync(Actor, true, ct));

    [HttpPut("profile"), Authorize(Roles = Seller)]
    public async Task<IActionResult> Profile(ProfileInput input, CancellationToken ct)
    {
        if (input.Theme is not ("light" or "dark") || input.Phone.Any(c => !char.IsDigit(c) && !" +-().".Contains(c)))
            return BadRequest(new { message = "Check your phone number and theme." });
        var user = await db.Users.SingleAsync(u => u.Id == Actor, ct);
        var settings = await db.SupplierProfiles.FindAsync([Actor], ct);
        if (settings == null)
        {
            settings = new SupplierProfile { UserId = Actor };
            db.SupplierProfiles.Add(settings);
        }
        if (input.Version != settings.Version)
            return Stale();
        user.FullName = input.Name.Trim();
        if ((user.PhoneNumber ?? "") != input.Phone.Trim())
        {
            user.PhoneNumber = input.Phone.Trim();
            user.PhoneNumberConfirmed = false;
        }
        user.ConcurrencyStamp = Guid.NewGuid().ToString();
        settings.Company = input.Company.Trim();
        settings.Theme = input.Theme;
        settings.Notifications = input.Notifications;
        settings.Version++;
        return await Save(ct);
    }

    [HttpPost("proposals"), Authorize(Roles = Seller)]
    public async Task<IActionResult> Proposal(ProposalInput input, CancellationToken ct)
    {
        var hasStructuredLines = input.Lines is { Length: > 0 };
        var details = input.Details ?? new Offer("", "", "", "", "", "", "", "", "", "", "", "", "", "");
        if (!hasStructuredLines && (input.Details is null || !SupplierPortalService.ValidOffer(details, input.Submit)))
            return BadRequest(
                new
                {
                    message = "Check the required new-product proposal fields, positive price, minimum quantity and stock.",
                }
            );
        if (
            input.Lines is { Length: > 0 } lines
            && (
                lines.Length > 50
                || lines.Any(line =>
                    line.ProductSkuId == Guid.Empty
                    || line.ProposedOrderQuantity <= 0
                    || line.MinimumOrderQuantity <= 0
                    || line.UnitPrice <= 0
                    || line.UnitPrice >= 1000000000000m
                    || decimal.Round(line.UnitPrice, 2) != line.UnitPrice
                    || line.AvailableQuantity is < 0 or >= 10000000000000m
                    || line.AvailableQuantity.HasValue
                        && decimal.Round(line.AvailableQuantity.Value, 3) != line.AvailableQuantity.Value
                )
                || lines.Select(line => line.ProductSkuId).Distinct().Count() != lines.Length
            )
        )
            return BadRequest(
                new
                {
                    message = "Use distinct active product SKUs and valid order quantity, price, minimum quantity and availability values.",
                }
            );
        if (
            input.BuyerId != null && !await directory.Users(Buyer).AnyAsync(u => u.Id == input.BuyerId, ct)
            || input.Submit && input.BuyerId == null
        )
            return BadRequest(new { message = "Select an active Purchasing Manager." });

        var catalogueLines = new List<SupplierProposalLine>();
        if (hasStructuredLines)
        {
            var submittedLines = input.Lines!;
            var skuIds = submittedLines.Select(line => line.ProductSkuId).ToArray();
            var products = await db
                .ProductSkus.AsNoTracking()
                .Where(sku =>
                    skuIds.Contains(sku.Id) && sku.Product.Status == "Active" && sku.Product.BaseUnit.Status == "Active"
                )
                .Select(sku => new
                {
                    sku.Id,
                    sku.VariantId,
                    sku.Sku,
                    Product = sku.Product.Name,
                    Unit = sku.Product.BaseUnit.Name,
                })
                .ToDictionaryAsync(product => product.Id, ct);
            if (products.Count != skuIds.Length)
                return BadRequest(new { message = "Select only active product SKUs from the catalogue." });
            catalogueLines = submittedLines
                .Select(line =>
                {
                    var product = products[line.ProductSkuId];
                    return new SupplierProposalLine
                    {
                        ProductSkuId = product.Id,
                        SkuSnapshot = product.Sku,
                        ProductNameSnapshot = product.Product,
                        UnitNameSnapshot = product.Unit,
                        ProposedOrderQuantity = line.ProposedOrderQuantity,
                        UnitPrice = line.UnitPrice,
                        MinimumOrderQuantity = line.MinimumOrderQuantity,
                        AvailableQuantity = line.AvailableQuantity,
                    };
                })
                .ToList();
        }

        SupplierProposal? item;
        if (input.Id.HasValue)
        {
            item = await db
                .SupplierProposals.Include(x => x.Lines)
                .SingleOrDefaultAsync(x => x.SupplierId == Actor && x.Id == input.Id, ct);
            if (item == null)
                return NotFound();
            if (item.Status is not ("Draft" or "Revision asked"))
                return Stale();
        }
        else
        {
            item = new SupplierProposal { SupplierId = Actor };
            db.SupplierProposals.Add(item);
        }
        if (item.Version != input.Version)
            return Stale();
        item.Details = SupplierPortalService.Serialize(details);
        if (input.Lines is not null)
        {
            var nextSkuIds = catalogueLines.Select(line => line.ProductSkuId).ToHashSet();
            foreach (var removed in item.Lines.Where(line => !nextSkuIds.Contains(line.ProductSkuId)).ToArray())
            {
                item.Lines.Remove(removed);
                db.SupplierProposalLines.Remove(removed);
            }
            foreach (var submitted in catalogueLines)
            {
                var existing = item.Lines.SingleOrDefault(line => line.ProductSkuId == submitted.ProductSkuId);
                if (existing is null)
                {
                    item.Lines.Add(submitted);
                    continue;
                }
                existing.SkuSnapshot = submitted.SkuSnapshot;
                existing.ProductNameSnapshot = submitted.ProductNameSnapshot;
                existing.UnitNameSnapshot = submitted.UnitNameSnapshot;
                existing.ProposedOrderQuantity = submitted.ProposedOrderQuantity;
                existing.UnitPrice = submitted.UnitPrice;
                existing.MinimumOrderQuantity = submitted.MinimumOrderQuantity;
                existing.AvailableQuantity = submitted.AvailableQuantity;
            }
        }
        item.BuyerId = input.BuyerId;
        item.Status = input.Submit ? "Pending review" : "Draft";
        item.UpdatedAt = portal.Now;
        item.Version++;
        if (input.Submit)
        {
            var supplierEvent = portal.RecordBusinessEvent(
                Actor,
                item.BuyerId,
                false,
                "Proposal",
                $"PROP-{item.Id:N}"[..13],
                item.Status,
                string.IsNullOrWhiteSpace(details.Name)
                    ? catalogueLines.FirstOrDefault()?.ProductNameSnapshot ?? "Supplier proposal"
                    : details.Name
            );
            await emailOutbox.EnqueuePurchasingManagerAsync(
                supplierEvent,
                EmailNotificationPreference.SupplierResponses,
                PurchasingEmailEventType.SupplierProposalSubmitted,
                ct
            );
        }
        else
        {
            portal.Record(Actor, null, false, "Proposal", $"PROP-{item.Id:N}"[..13], item.Status, details.Name);
        }
        return await Save(ct);
    }

    [HttpPost(Purchasing + "/proposals/{id:guid}/review"), Authorize(Roles = Buyer)]
    public async Task<IActionResult> Review(Guid id, DecisionInput input, CancellationToken ct)
    {
        var item = await db.SupplierProposals.SingleOrDefaultAsync(
            x => x.BuyerId == Actor && x.Id == id && x.Status != "Draft",
            ct
        );
        if (item == null)
            return NotFound();
        if (item.Status != "Pending review" || item.Version != input.Version)
            return Stale();
        if (input.Status is not ("Approved" or "Revision asked" or "Rejected"))
            return BadRequest();
        item.Status = input.Status;
        item.UpdatedAt = portal.Now;
        item.Version++;
        var supplierEvent = portal.RecordBusinessEvent(
            item.SupplierId,
            Actor,
            true,
            "Proposal",
            $"PROP-{id:N}"[..13],
            input.Status,
            input.Note.Trim()
        );
        await emailOutbox.EnqueueSupplierAsync(supplierEvent, PurchasingEmailEventType.SupplierProposalReviewed, ct);
        return await Save(ct);
    }

    [HttpPost(Purchasing + "/orders/{id:guid}/release"), Authorize(Roles = Buyer)]
    public async Task<IActionResult> Release(Guid id, ReleaseInput input, CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        if (db.Database.IsNpgsql())
            await db.Database.ExecuteSqlInterpolatedAsync(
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
        var result = await Save(ct);
        if (result is NoContentResult)
            await transaction.CommitAsync(ct);
        return result;
    }

    [HttpPost("orders/{id:guid}/response"), Authorize(Roles = Seller)]
    public Task<IActionResult> Respond(Guid id, DecisionInput input, CancellationToken ct) =>
        Update(id, input, false, ct);

    [HttpPost("orders/{id:guid}/shipment"), Authorize(Roles = Seller)]
    public Task<IActionResult> Ship(Guid id, DecisionInput input, CancellationToken ct) => Update(id, input, true, ct);

    [HttpPost("orders/{id:guid}/delivery-note"), Authorize(Roles = Seller)]
    public async Task<IActionResult> DeliveryNote(Guid id, DeliveryNoteInput input, CancellationToken ct)
    {
        var order = await portal.Orders.SingleOrDefaultAsync(o => o.SupplierId == Actor && o.PurchaseOrderId == id, ct);
        if (order == null)
            return NotFound();
        var view = (await portal.ViewsAsync([order], ct)).Single();
        if (order.Version != input.Version)
            return Stale();
        if (order.Response != "Accepted" || view.Receipts.Length > 0)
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
        var priorQuantities = await db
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
        db.SupplierDeliveryNotes.Add(document);
        order.Version++;
        portal.Record(
            order.SupplierId,
            order.BuyerId,
            false,
            "Delivery note",
            view.Reference,
            document.Reference,
            $"Supplier delivery note {document.Reference} issued."
        );
        var result = await Save(ct);
        if (result is not NoContentResult)
            return result;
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
        var order = await portal.Orders.SingleOrDefaultAsync(o => o.SupplierId == Actor && o.PurchaseOrderId == id, ct);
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
        var supplierEvent = portal.RecordBusinessEvent(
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
        var order = await portal.Orders.SingleOrDefaultAsync(o => o.SupplierId == Actor && o.PurchaseOrderId == id, ct);
        if (order == null)
            return NotFound();
        var view = (await portal.ViewsAsync([order], ct)).Single();
        if (input.Version != order.Version || !view.CanInvoice)
            return Stale();
        order.InvoicedAt = portal.Now;
        order.Version++;
        var supplierEvent = portal.RecordBusinessEvent(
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

    [HttpGet("~/api/warehouse/supplier-returns/receipts"), Authorize(Roles = "WarehouseManager")]
    public async Task<IActionResult> ReturnableLines(CancellationToken ct)
    {
        var sites =
            from a in db.UserLocationAssignments
            join l in db.Locations on a.LocationId equals l.Id
            where a.UserId == Actor && l.Type == "Warehouse" && l.Status == "Active"
            select l.Code;
        var rows = await (
            from line in db.WarehouseGoodsReceiptLines.AsNoTracking()
            join order in db.SupplierOrders on line.GoodsReceipt.PurchaseOrderId equals order.PurchaseOrderId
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
                    - db.SupplierReturns.Where(r => r.ReceiptLineId == line.Id).Sum(r => r.Quantity),
            }
        )
            .Where(x => x.remaining > 0)
            .ToListAsync(ct);
        return Ok(rows);
    }

    [HttpPost("~/api/warehouse/supplier-returns"), Authorize(Roles = "WarehouseManager")]
    public async Task<IActionResult> ReportReturn(ReturnInput input, CancellationToken ct)
    {
        if (input.Reason is not ("Damaged" or "Expired"))
            return BadRequest();
        var line = await db
            .WarehouseGoodsReceiptLines.Include(l => l.GoodsReceipt)
            .SingleOrDefaultAsync(l => l.Id == input.ReceiptLineId, ct);
        if (line?.GoodsReceipt.PurchaseOrderId == null)
            return NotFound();
        var receipt = line.GoodsReceipt;
        if (
            !await db.UserLocationAssignments.AnyAsync(
                a =>
                    a.UserId == Actor
                    && db.Locations.Any(l =>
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
        var count = await db.SupplierReturns.Where(x => x.ReceiptLineId == line.Id).SumAsync(x => x.Quantity, ct);
        if (input.Quantity > line.ReceivedQty - count)
            return BadRequest();
        db.SupplierReturns.Add(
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
        portal.Record(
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

    [HttpPost("messages"), Authorize(Roles = Seller)]
    public Task<IActionResult> Message(MessageInput input, CancellationToken ct) => Send(input, false, ct);

    [HttpPost(Purchasing + "/messages"), Authorize(Roles = Buyer)]
    public Task<IActionResult> Reply(MessageInput input, CancellationToken ct) => Send(input, true, ct);

    private async Task<IActionResult> Send(MessageInput input, bool buyer, CancellationToken ct)
    {
        if (!await directory.Users(buyer ? Seller : Buyer).AnyAsync(u => u.Id == input.ContactId && u.Id != Actor, ct))
            return NotFound();
        portal.Record(
            buyer ? input.ContactId : Actor,
            buyer ? Actor : input.ContactId,
            buyer,
            "Chat",
            "",
            "Message",
            input.Text.Trim()
        );
        return await Save(ct);
    }

    [HttpPost("notifications/{id:guid}/dismiss"), Authorize(Roles = Seller)]
    public async Task<IActionResult> Dismiss(Guid id, CancellationToken ct)
    {
        var item = await db.SupplierEvents.SingleOrDefaultAsync(
            e => e.Id == id && e.SupplierId == Actor && e.FromBuyer,
            ct
        );
        if (item == null)
            return NotFound();
        item.Dismissed = true;
        return await Save(ct);
    }

    [HttpPost("messages/{contactId}/read"), Authorize(Roles = Seller)]
    public async Task<IActionResult> Read(string contactId, CancellationToken ct)
    {
        await db
            .SupplierEvents.Where(e =>
                e.SupplierId == Actor && e.BuyerId == contactId && e.FromBuyer && e.Kind == "Chat" && !e.Read
            )
            .ExecuteUpdateAsync(set => set.SetProperty(e => e.Read, true), ct);
        return NoContent();
    }
}
