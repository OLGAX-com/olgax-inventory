using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Purchasing.Orders;
using Aurevix.Api.Modules.Supplier;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Purchasing.Opportunities;

public sealed class PurchasingLowStockOpportunityService(
    ApplicationDbContext db,
    SupplierDirectory supplierDirectory,
    PurchasingDemandService demand,
    TimeProvider clock
)
{
    public async Task<LowStockSupplierChoice[]> EligibleSuppliersAsync(Guid productSkuId, CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        return await (
            from offer in db.SupplierOffers.AsNoTracking()
            join supplier in supplierDirectory.Users(SystemRoles.Supplier) on offer.SupplierId equals supplier.Id
            where
                offer.ProductSkuId == productSkuId
                && offer.Status == "Active"
                && (offer.ValidUntilUtc == null || offer.ValidUntilUtc > now)
                && offer.ProductSku.Product.Status == "Active"
                && offer.ProductSku.Product.BaseUnit.Status == "Active"
            orderby supplier.FullName ?? supplier.UserName
            select new LowStockSupplierChoice(supplier.Id, supplier.FullName ?? supplier.UserName!)
        )
            .Distinct()
            .ToArrayAsync(ct);
    }

    public async Task<LowStockOpportunityView[]> ForPurchasingManagerAsync(string managerId, CancellationToken ct) =>
        await db
            .LowStockOpportunities.AsNoTracking()
            .Where(x => x.PurchasingManagerId == managerId)
            .OrderBy(x => x.Reference)
            .Select(ViewProjection())
            .ToArrayAsync(ct);

    public async Task<LowStockOpportunityView[]> ForSupplierAsync(string supplierId, CancellationToken ct) =>
        await db
            .LowStockOpportunities.AsNoTracking()
            .Where(x => x.SupplierId == supplierId && x.Status == "Active")
            .OrderBy(x => x.Reference)
            .Select(ViewProjection())
            .ToArrayAsync(ct);

    public async Task<LowStockOpportunityView?> ShareAsync(
        string managerId,
        ShareLowStockOpportunityInput input,
        CancellationToken ct
    )
    {
        if (
            input.ProductSkuId == Guid.Empty
            || string.IsNullOrWhiteSpace(input.SupplierId)
            || input.RequiredQuantity <= 0
            || input.SupplierId.Length > PurchaseOrderLimits.MaximumReferenceIdLength
        )
            return null;

        var stock = await demand.StockAsync(ct);
        if (!stock.Any(x => x.ProductId == input.ProductSkuId && x.Status is "Low Stock" or "Out of Stock"))
            return null;

        var product = await db
            .ProductSkus.AsNoTracking()
            .Where(x =>
                x.Id == input.ProductSkuId && x.Product.Status == "Active" && x.Product.BaseUnit.Status == "Active"
            )
            .Select(x => new
            {
                x.Id,
                x.VariantId,
                x.Sku,
                ProductName = x.Product.Name,
                UnitName = x.Product.BaseUnit.Name,
            })
            .SingleOrDefaultAsync(ct);
        if (product is null)
            return null;

        var eligibleSuppliers = await EligibleSuppliersAsync(input.ProductSkuId, ct);
        var supplier = eligibleSuppliers.SingleOrDefault(x => x.SupplierId == input.SupplierId);
        if (supplier is null)
            return null;
        if (
            await db.LowStockOpportunities.AnyAsync(
                x => x.ProductSkuId == input.ProductSkuId && x.SupplierId == input.SupplierId && x.Status == "Active",
                ct
            )
        )
            throw new LowStockOpportunityDuplicateException();

        var now = clock.GetUtcNow();
        var id = Guid.NewGuid();
        var reference = $"LSO-{now:yyyyMMdd}-{id:N}"[..21].ToUpperInvariant();
        var opportunity = new LowStockOpportunity
        {
            Id = id,
            Reference = reference,
            ProductSkuId = product.Id,
            PurchasingManagerId = managerId,
            SupplierId = supplier.SupplierId,
            RequiredQuantity = input.RequiredQuantity,
            CreatedAtUtc = now,
            Status = "Active",
            Version = 1,
        };
        db.LowStockOpportunities.Add(opportunity);
        db.SupplierEvents.Add(
            new SupplierEvent
            {
                SupplierId = supplier.SupplierId,
                BuyerId = managerId,
                FromBuyer = true,
                Kind = "Low-stock opportunity",
                Reference = reference,
                Status = "Active",
                Text =
                    $"Purchasing shared a product requirement for {product.Sku}: {input.RequiredQuantity} {product.UnitName}.",
                At = now,
            }
        );
        await db.SaveChangesAsync(ct);
        return new LowStockOpportunityView(
            opportunity.Id,
            opportunity.Reference,
            product.Id,
            product.VariantId,
            product.Sku,
            product.ProductName,
            product.UnitName,
            managerId,
            supplier.SupplierId,
            supplier.SupplierName,
            opportunity.RequiredQuantity,
            opportunity.CreatedAtUtc,
            opportunity.Status,
            opportunity.Version
        );
    }

    public async Task<bool> WithdrawAsync(string managerId, Guid id, CancellationToken ct)
    {
        var opportunity = await db
            .LowStockOpportunities.Include(x => x.ProductSku)
                .ThenInclude(x => x.Product)
                    .ThenInclude(x => x.BaseUnit)
            .SingleOrDefaultAsync(x => x.Id == id && x.PurchasingManagerId == managerId && x.Status == "Active", ct);
        if (opportunity is null)
            return false;

        opportunity.Status = "Withdrawn";
        opportunity.Version++;
        db.SupplierEvents.Add(
            new SupplierEvent
            {
                SupplierId = opportunity.SupplierId,
                BuyerId = managerId,
                FromBuyer = true,
                Kind = "Low-stock opportunity",
                Reference = opportunity.Reference,
                Status = "Withdrawn",
                Text = $"Purchasing withdrew the product requirement for {opportunity.ProductSku.Sku}.",
                At = clock.GetUtcNow(),
            }
        );
        await db.SaveChangesAsync(ct);
        return true;
    }

    private static System.Linq.Expressions.Expression<
        Func<LowStockOpportunity, LowStockOpportunityView>
    > ViewProjection() =>
        x => new LowStockOpportunityView(
            x.Id,
            x.Reference,
            x.ProductSkuId,
            x.ProductSku.VariantId,
            x.ProductSku.Sku,
            x.ProductSku.Product.Name,
            x.ProductSku.Product.BaseUnit.Name,
            x.PurchasingManagerId,
            x.SupplierId,
            x.Supplier.FullName ?? x.Supplier.UserName!,
            x.RequiredQuantity,
            x.CreatedAtUtc,
            x.Status,
            x.Version
        );
}

public sealed class LowStockOpportunityDuplicateException : Exception;
