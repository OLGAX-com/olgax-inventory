using System.Text.Json;
using Aurevix.Api.Auth;
using Aurevix.Api.Modules.Purchasing.Opportunities;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Supplier;

public sealed partial class SupplierPortalService
{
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
            .Users(buyer ? SystemRoles.Supplier : SystemRoles.PurchasingManager)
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
}
