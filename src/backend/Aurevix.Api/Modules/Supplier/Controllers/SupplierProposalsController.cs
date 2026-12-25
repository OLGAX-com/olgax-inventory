using Aurevix.Api.Data;
using Aurevix.Api.Modules.Purchasing.Notifications;
using Aurevix.Api.Shared.Email;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Supplier;

public sealed class SupplierProposalsController(
    ApplicationDbContext db,
    SupplierDirectory directory,
    SupplierPortalService portal,
    PurchasingEmailOutboxService emailOutbox
) : SupplierPortalControllerBase(db)
{
    /// <summary>Saves a draft or sends the proposal to a Purchasing Manager.</summary>
    [HttpPost("proposals"), Authorize(Roles = Seller)]
    public async Task<IActionResult> Proposal(ProposalInput input, CancellationToken ct)
    {
        // A proposal offers catalogue products (lines) or describes a new product (details).
        var lines = input.Lines ?? [];
        var details = input.Details ?? new Offer("", "", "", "", "", "", "", "", "", "", "", "", "", "");
        if (lines.Length == 0 && (input.Details is null || !SupplierProposalRules.IsValidOffer(details, input.Submit)))
            return Problem400(
                "Check the required new-product proposal fields, positive price, minimum quantity and stock."
            );
        if (!SupplierProposalRules.AreValidLines(lines))
            return Problem400(
                "Use distinct active product SKUs and valid order quantity, price, minimum quantity and availability values."
            );
        var buyerIsActive =
            input.BuyerId != null && await directory.Users(Buyer).AnyAsync(u => u.Id == input.BuyerId, ct);
        if (input.BuyerId == null ? input.Submit : !buyerIsActive)
            return Problem400("Select an active Purchasing Manager.");
        var catalogueLines = await CatalogueLinesAsync(lines, ct);
        if (catalogueLines is null)
            return Problem400("Select only active product SKUs from the catalogue.");

        SupplierProposal? item;
        if (input.Id.HasValue)
        {
            item = await Db
                .SupplierProposals.Include(x => x.Lines)
                .SingleOrDefaultAsync(x => x.SupplierId == Actor && x.Id == input.Id, ct);
            if (item == null)
                return NotFound();
            if (!SupplierProposalRules.CanEdit(item.Status))
                return Stale();
        }
        else
        {
            item = new SupplierProposal { SupplierId = Actor };
            Db.SupplierProposals.Add(item);
        }
        if (item.Version != input.Version)
            return Stale();
        item.Details = SupplierPortalService.Serialize(details);
        if (input.Lines is not null)
            ReplaceLines(item, catalogueLines);
        item.BuyerId = input.BuyerId;
        item.Status = input.Submit ? SupplierProposalRules.PendingReview : SupplierProposalRules.Draft;
        item.UpdatedAt = portal.Now;
        item.Version++;
        if (input.Submit)
        {
            var supplierEvent = portal.RecordEvent(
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
            portal.RecordEvent(Actor, null, false, "Proposal", $"PROP-{item.Id:N}"[..13], item.Status, details.Name);
        }
        return await Save(ct);
    }

    /// <summary>Copies the product names into the proposal. Returns null when a product is not active.</summary>
    private async Task<List<SupplierProposalLine>?> CatalogueLinesAsync(
        SupplierProposalLineInput[] lines,
        CancellationToken ct
    )
    {
        var skuIds = lines.Select(line => line.ProductSkuId).ToArray();
        var products = await Db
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
            return null;
        return lines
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

    /// <summary>Keeps the rows of products that stay in the proposal, so their ids do not change.</summary>
    private void ReplaceLines(SupplierProposal item, List<SupplierProposalLine> next)
    {
        var nextSkuIds = next.Select(line => line.ProductSkuId).ToHashSet();
        foreach (var removed in item.Lines.Where(line => !nextSkuIds.Contains(line.ProductSkuId)).ToArray())
        {
            item.Lines.Remove(removed);
            Db.SupplierProposalLines.Remove(removed);
        }
        foreach (var submitted in next)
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

    [HttpPost(Purchasing + "/proposals/{id:guid}/review"), Authorize(Roles = Buyer)]
    public async Task<IActionResult> Review(Guid id, DecisionInput input, CancellationToken ct)
    {
        var item = await Db.SupplierProposals.SingleOrDefaultAsync(
            x => x.BuyerId == Actor && x.Id == id && x.Status != SupplierProposalRules.Draft,
            ct
        );
        if (item == null)
            return NotFound();
        if (item.Status != SupplierProposalRules.PendingReview || item.Version != input.Version)
            return Stale();
        if (!SupplierProposalRules.Decisions.Contains(input.Status))
            return Problem400("Choose Approved, Revision asked or Rejected.");
        item.Status = input.Status;
        item.UpdatedAt = portal.Now;
        item.Version++;
        var supplierEvent = portal.RecordEvent(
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

    private BadRequestObjectResult Problem400(string message) => BadRequest(new { message });
}
