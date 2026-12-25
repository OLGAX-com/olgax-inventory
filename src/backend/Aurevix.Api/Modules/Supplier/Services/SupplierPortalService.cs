using System.Globalization;
using System.Text.Json;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Purchasing.Notifications;
using Aurevix.Api.Modules.Purchasing.Opportunities;
using Aurevix.Api.Modules.Warehouse;
using Aurevix.Api.Modules.Warehouse.Contracts;
using Aurevix.Api.Shared.Email;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Supplier;

public sealed class SupplierPortalService(
    ApplicationDbContext db,
    SupplierDirectory directory,
    TimeProvider clock,
    PurchasingEmailOutboxService emailOutbox
)
{
    public DateTimeOffset Now => clock.GetUtcNow();
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public static string Serialize(Offer offer) => JsonSerializer.Serialize(offer, Json);

    public static bool ValidOffer(Offer o, bool submit)
    {
        static bool Whole(string s, int min) =>
            int.TryParse(s, NumberStyles.None, CultureInfo.InvariantCulture, out var n) && n >= min;
        if (string.IsNullOrWhiteSpace(o.Name))
            return false;
        if (
            submit
            && (
                string.IsNullOrWhiteSpace(o.Category)
                || string.IsNullOrWhiteSpace(o.Description)
                || string.IsNullOrWhiteSpace(o.Price)
                || string.IsNullOrWhiteSpace(o.Moq)
            )
        )
            return false;
        if (
            o.Price.Length > 0
            && (
                !decimal.TryParse(o.Price, NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out var amount)
                || amount <= 0
                || amount >= 1000000000000m
                || decimal.Round(amount, 2) != amount
            )
        )
            return false;
        return (o.Moq.Length == 0 || Whole(o.Moq, 1)) && (o.Stock.Length == 0 || Whole(o.Stock, 0));
    }

    public void Record(
        string supplier,
        string? buyer,
        bool fromBuyer,
        string kind,
        string reference,
        string status,
        string text
    )
    {
        _ = RecordBusinessEvent(supplier, buyer, fromBuyer, kind, reference, status, text);
    }

    public SupplierEvent RecordBusinessEvent(
        string supplier,
        string? buyer,
        bool fromBuyer,
        string kind,
        string reference,
        string status,
        string text
    )
    {
        var supplierEvent = new SupplierEvent
        {
            SupplierId = supplier,
            BuyerId = buyer,
            FromBuyer = fromBuyer,
            Kind = kind,
            Reference = reference,
            Status = status,
            Text = text,
            At = Now,
        };
        db.SupplierEvents.Add(supplierEvent);
        return supplierEvent;
    }

    public IQueryable<SupplierOrder> Orders =>
        db.SupplierOrders.Include(x => x.Revision).ThenInclude(x => x.Lines).Include(x => x.Prices).AsSplitQuery();

    // Supplier actions never write warehouse receipt state or stock.
    private static string[] Responses(SupplierOrder o, bool hasReceipt) =>
        hasReceipt || o.Shipment != null || o.Response is "Unable to fulfil" or "Accepted"
            ? []
            : new[] { "Accepted", "Needs clarification", "On hold", "Unable to fulfil" }
                .Where(x => x != o.Response)
                .ToArray();

    private static string[] Shipments(SupplierOrder o, bool hasReceipt)
    {
        if (hasReceipt || o.Response != "Accepted")
            return [];
        return o.Shipment switch
        {
            null => ["Dispatched"],
            "Dispatched" => ["In Transit", "Delayed", "Arrived at Warehouse"],
            "In Transit" => ["Out for Delivery", "Delivery Attempted", "Delayed", "Arrived at Warehouse"],
            "Out for Delivery" => ["Delivery Attempted", "Delayed", "Arrived at Warehouse"],
            "Delayed" or "Delivery Attempted" => ["In Transit", "Out for Delivery", "Arrived at Warehouse"],
            _ => [],
        };
    }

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
        return orders
            .Select(o =>
            {
                var revision = o.Revision;
                var items = revision.Lines.OrderBy(x => x.LineNumber).ToList();
                var detail = receipts
                    .Where(r =>
                        r.PurchaseOrderId == o.PurchaseOrderId
                        && r.WarehouseCode == o.WarehouseCode
                        && r.ReceivedAtUtc >= o.IssuedAt
                    )
                    .SelectMany(r =>
                        r.Lines.Where(l =>
                                items.Any(i =>
                                    string.Equals(i.ProductCodeSnapshot, l.Sku, StringComparison.OrdinalIgnoreCase)
                                )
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
                            .Where(d =>
                                string.Equals(d.Line.Sku, i.ProductCodeSnapshot, StringComparison.OrdinalIgnoreCase)
                            )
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
                    Responses(o, detail.Count > 0),
                    Shipments(o, detail.Count > 0),
                    received && o.Response == "Accepted" && returns.Length == 0 && o.InvoicedAt == null,
                    deliveryNotes
                );
            })
            .ToArray();
    }

    public async Task<object> WorkspaceAsync(string id, bool buyer, CancellationToken ct)
    {
        var user = await db.Users.AsNoTracking().SingleAsync(u => u.Id == id, ct);
        var profile = buyer
            ? null
            : await db.SupplierProfiles.AsNoTracking().SingleOrDefaultAsync(x => x.UserId == id, ct);
        var orders = await Orders
            .AsNoTracking()
            .Where(x => buyer ? x.BuyerId == id : x.SupplierId == id)
            .ToListAsync(ct);
        var proposals = await db
            .SupplierProposals.AsNoTracking()
            .Include(x => x.Lines)
                .ThenInclude(line => line.ProductSku)
                    .ThenInclude(sku => sku.Product)
            .Where(x => buyer ? x.BuyerId == id && x.Status != "Draft" : x.SupplierId == id)
            .ToListAsync(ct);
        var contacts = await directory
            .Users(buyer ? "Supplier" : "PurchasingManager")
            .Select(u => new
            {
                u.Id,
                username = u.UserName,
                name = u.FullName ?? u.UserName,
            })
            .ToListAsync(ct);
        var events = await db
            .SupplierEvents.AsNoTracking()
            .Where(e => buyer ? e.BuyerId == id : e.SupplierId == id)
            .Select(e => new
            {
                e.Id,
                contactId = buyer ? e.SupplierId : e.BuyerId,
                incoming = e.FromBuyer != buyer,
                e.Kind,
                e.Reference,
                e.Status,
                e.Text,
                e.At,
                e.Read,
                e.Dismissed,
            })
            .ToListAsync(ct);
        return new
        {
            profile = new
            {
                name = user.FullName ?? user.UserName,
                username = user.UserName,
                email = user.Email ?? "",
                phone = user.PhoneNumber ?? "",
                company = profile?.Company ?? "",
                theme = profile?.Theme ?? "light",
                notifications = profile?.Notifications ?? true,
                version = profile?.Version ?? 0,
            },
            contacts,
            events = events.OrderByDescending(x => x.At),
            orders = await ViewsAsync(orders.OrderByDescending(x => x.IssuedAt).ToList(), ct),
            proposals = proposals
                .OrderByDescending(x => x.UpdatedAt)
                .Select(x => new
                {
                    x.Id,
                    contactId = buyer ? x.SupplierId : x.BuyerId,
                    x.UpdatedAt,
                    x.Status,
                    x.Version,
                    details = JsonSerializer.Deserialize<Offer>(x.Details, Json),
                    lines = x
                        .Lines.OrderBy(line => line.SkuSnapshot)
                        .Select(line => new SupplierProposalLineView(
                            line.ProductSkuId,
                            line.ProductSku.VariantId,
                            line.SkuSnapshot,
                            line.ProductNameSnapshot,
                            line.UnitNameSnapshot,
                            line.ProposedOrderQuantity,
                            line.UnitPrice,
                            line.MinimumOrderQuantity,
                            line.AvailableQuantity
                        )),
                }),
            opportunities = buyer
                ? null
                : await db
                    .LowStockOpportunities.AsNoTracking()
                    .Where(x => x.SupplierId == id && x.Status == "Active")
                    .OrderBy(x => x.Reference)
                    .Select(x => new SupplierLowStockOpportunityView(
                        x.Id,
                        x.Reference,
                        x.ProductSkuId,
                        x.ProductSku.VariantId,
                        x.ProductSku.Sku,
                        x.ProductSku.Product.Name,
                        x.ProductSku.Product.BaseUnit.Name,
                        x.RequiredQuantity,
                        x.CreatedAtUtc,
                        x.Status
                    ))
                    .ToArrayAsync(ct),
            drafts = buyer ? await PublishableAsync(id, ct) : null,
        };
    }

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
            order.Response != "Accepted"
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
        var supplierEvent = RecordBusinessEvent(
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

    // Exclude pilot identifiers, unpublished drafts of other buyers and old revisions.
    private async Task<object[]> PublishableAsync(string id, CancellationToken ct)
    {
        var revisions = await db
            .PurchaseOrderRevisions.AsNoTracking()
            .Include(r => r.Lines)
            .Where(r =>
                r.CreatedByUserId == id
                && r.PurchaseOrder!.CreatedByUserId == id
                && r.Revision == r.PurchaseOrder.Revision
                && !db.SupplierOrders.Any(s => s.PurchaseOrderId == r.PurchaseOrderId)
            )
            .ToListAsync(ct);
        return revisions
            .Where(r =>
                Guid.TryParse(r.WarehouseId, out _)
                && Guid.TryParse(r.SupplierId, out _)
                && r.Lines.All(l => Guid.TryParse(l.ProductId, out _))
            )
            .Select(r =>
                (object)
                    new
                    {
                        id = r.PurchaseOrderId,
                        r.Reference,
                        r.Revision,
                        supplier = r.SupplierNameSnapshot,
                        warehouse = r.WarehouseNameSnapshot,
                        lines = r
                            .Lines.OrderBy(l => l.LineNumber)
                            .Select(l => new
                            {
                                product = l.ProductNameSnapshot,
                                sku = l.ProductCodeSnapshot,
                                l.Quantity,
                                unit = l.UnitSnapshot,
                            }),
                    }
            )
            .ToArray();
    }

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
        var supplier = await directory.Users("Supplier").SingleOrDefaultAsync(u => u.Id == revision.SupplierId, ct);
        var lines = revision.Lines.OrderBy(l => l.LineNumber).ToArray();
        if (
            warehouse == null
            || supplier == null
            || supplier.UserName != revision.SupplierNameSnapshot
            || lines.Length != input.UnitPrices.Length
            || lines.Select(l => l.ProductId).Distinct().Count() != lines.Length
            || input.UnitPrices.Any(p => p <= 0 || p >= 1000000000000m || decimal.Round(p, 2) != p)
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
        var supplierEvent = RecordBusinessEvent(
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
