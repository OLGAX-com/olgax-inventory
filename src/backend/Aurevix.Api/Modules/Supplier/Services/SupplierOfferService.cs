using Aurevix.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Supplier;

public sealed class SupplierOfferService(ApplicationDbContext db, TimeProvider clock)
{
    public DateTimeOffset Now => clock.GetUtcNow();

    public async Task<IReadOnlyList<SupplierOfferProductResponse>> ProductsAsync(CancellationToken ct) =>
        await (
            from sku in db.ProductSkus.AsNoTracking()
            join product in db.Products.AsNoTracking() on sku.ProductId equals product.Id
            join unit in db.Units.AsNoTracking() on product.BaseUnitId equals unit.Id
            where product.Status == "Active" && unit.Status == "Active"
            orderby product.Name, sku.Sku
            select new SupplierOfferProductResponse(
                sku.Id,
                sku.VariantId,
                sku.Sku,
                product.Name,
                unit.Id,
                unit.Code,
                unit.Name
            )
        ).ToListAsync(ct);

    public async Task<SupplierOfferPage> SupplierListAsync(
        string supplierId,
        string? search,
        string? status,
        int page,
        int pageSize,
        CancellationToken ct
    )
    {
        var query = Query().Where(x => x.SupplierId == supplierId);
        if (status is "Active" or "Withdrawn")
            query = query.Where(x => x.Status == status);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLowerInvariant();
            query = query.Where(x =>
                x.ProductSku.Sku.ToLower().Contains(term) || x.ProductSku.Product.Name.ToLower().Contains(term)
            );
        }
        return await PageAsync(query, page, pageSize, ct);
    }

    public async Task<SupplierOfferPage> PurchasingListAsync(
        Guid? productSkuId,
        string? supplierId,
        string? search,
        bool availableOnly,
        decimal? minPrice,
        decimal? maxPrice,
        int page,
        int pageSize,
        CancellationToken ct
    )
    {
        var now = Now;
        var query = Query()
            .Where(x =>
                x.Status == "Active"
                && x.ProductSku.Product.Status == "Active"
                && x.ProductSku.Product.BaseUnit.Status == "Active"
                && (x.ValidUntilUtc == null || x.ValidUntilUtc > now)
            );
        if (productSkuId.HasValue)
            query = query.Where(x => x.ProductSkuId == productSkuId.Value);
        if (!string.IsNullOrWhiteSpace(supplierId))
            query = query.Where(x => x.SupplierId == supplierId.Trim());
        if (availableOnly)
            query = query.Where(x => x.AvailableQuantity.HasValue && x.AvailableQuantity > 0);
        if (minPrice.HasValue)
            query = query.Where(x => x.UnitPrice >= minPrice.Value);
        if (maxPrice.HasValue)
            query = query.Where(x => x.UnitPrice <= maxPrice.Value);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLowerInvariant();
            query = query.Where(x =>
                x.ProductSku.Sku.ToLower().Contains(term)
                || x.ProductSku.Product.Name.ToLower().Contains(term)
                || (
                    (x.Supplier.FullName ?? x.Supplier.UserName) != null
                    && (x.Supplier.FullName ?? x.Supplier.UserName)!.ToLower().Contains(term)
                )
            );
        }
        return await PageAsync(query, page, pageSize, ct);
    }

    public async Task<SupplierOfferResponse?> CreateAsync(
        string supplierId,
        SupplierOfferInput input,
        CancellationToken ct
    )
    {
        if (!Valid(input.UnitPrice, input.AvailableQuantity, input.ValidUntilUtc))
            return null;
        if (
            await db.SupplierOffers.AnyAsync(
                x => x.SupplierId == supplierId && x.ProductSkuId == input.ProductSkuId,
                ct
            )
        )
            throw new SupplierOfferDuplicateException();
        var product = await ActiveProductAsync(input.ProductSkuId, ct);
        if (product is null)
            return null;
        var now = Now;
        var offer = new SupplierOffer
        {
            SupplierId = supplierId,
            ProductSkuId = product.SkuId,
            CurrencyCode = "LKR",
            UnitPrice = input.UnitPrice,
            AvailableQuantity = input.AvailableQuantity,
            ValidUntilUtc = input.ValidUntilUtc?.ToUniversalTime(),
            Status = "Active",
            Version = 1,
            CreatedAtUtc = now,
            UpdatedAtUtc = now,
        };
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        db.SupplierOffers.Add(offer);
        db.SupplierOfferRevisions.Add(Revision(offer, product, supplierId, now));
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return await FindResponseAsync(offer.Id, ct)
            ?? throw new InvalidOperationException("Created supplier offer could not be reloaded.");
    }

    public async Task<SupplierOfferResponse?> UpdateAsync(
        string supplierId,
        Guid id,
        SupplierOfferUpdateInput input,
        CancellationToken ct
    )
    {
        if (!Valid(input.UnitPrice, input.AvailableQuantity, input.ValidUntilUtc))
            return null;
        var offer = await Query(tracking: true).SingleOrDefaultAsync(x => x.Id == id && x.SupplierId == supplierId, ct);
        if (offer is null)
            throw new SupplierOfferNotFoundException();
        if (offer.Version != input.Version)
            throw new SupplierOfferStaleException();
        var product = await ActiveProductAsync(input.ProductSkuId, ct);
        if (product is null)
            return null;
        if (
            await db.SupplierOffers.AnyAsync(
                x => x.SupplierId == supplierId && x.ProductSkuId == input.ProductSkuId && x.Id != id,
                ct
            )
        )
            throw new SupplierOfferDuplicateException();

        var now = Now;
        offer.ProductSkuId = product.SkuId;
        offer.UnitPrice = input.UnitPrice;
        offer.AvailableQuantity = input.AvailableQuantity;
        offer.ValidUntilUtc = input.ValidUntilUtc?.ToUniversalTime();
        offer.Status = "Active";
        offer.Version++;
        offer.UpdatedAtUtc = now;
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        db.SupplierOfferRevisions.Add(Revision(offer, product, supplierId, now));
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return await FindResponseAsync(offer.Id, ct)
            ?? throw new InvalidOperationException("Updated supplier offer could not be reloaded.");
    }

    public async Task<SupplierOfferResponse> WithdrawAsync(
        string supplierId,
        Guid id,
        int version,
        CancellationToken ct
    )
    {
        var offer = await Query(tracking: true).SingleOrDefaultAsync(x => x.Id == id && x.SupplierId == supplierId, ct)
            ?? throw new SupplierOfferNotFoundException();
        if (offer.Version != version || offer.Status != "Active")
            throw new SupplierOfferStaleException();
        var product = new ProductSnapshot(
            offer.ProductSku.Id,
            offer.ProductSku.Sku,
            offer.ProductSku.Product.Name,
            offer.ProductSku.Product.BaseUnitId,
            offer.ProductSku.Product.BaseUnit.Code,
            offer.ProductSku.Product.BaseUnit.Name
        );
        var now = Now;
        offer.Status = "Withdrawn";
        offer.Version++;
        offer.UpdatedAtUtc = now;
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        db.SupplierOfferRevisions.Add(Revision(offer, product, supplierId, now));
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return await FindResponseAsync(offer.Id, ct)
            ?? throw new InvalidOperationException("Withdrawn supplier offer could not be reloaded.");
    }

    public async Task<IReadOnlyList<SupplierOfferRevisionResponse>> HistoryAsync(
        Guid id,
        string? supplierId,
        CancellationToken ct
    )
    {
        if (
            !await db
                .SupplierOffers.AsNoTracking()
                .AnyAsync(x => x.Id == id && (supplierId == null || x.SupplierId == supplierId), ct)
        )
            throw new SupplierOfferNotFoundException();
        return await db
            .SupplierOfferRevisions.AsNoTracking()
            .Where(x => x.SupplierOfferId == id)
            .OrderByDescending(x => x.Revision)
            .Select(x => new SupplierOfferRevisionResponse(
                x.Revision,
                x.ProductSkuId,
                x.SkuSnapshot,
                x.ProductNameSnapshot,
                x.UnitNameSnapshot,
                x.CurrencyCode,
                x.UnitPrice,
                x.AvailableQuantity,
                x.ValidUntilUtc,
                x.Status,
                x.ActorId,
                x.Actor.FullName ?? x.Actor.UserName!,
                x.ChangedAtUtc
            ))
            .ToListAsync(ct);
    }

    private IQueryable<SupplierOffer> Query(bool tracking = false)
    {
        var query = db
            .SupplierOffers.AsSplitQuery()
            .Include(x => x.Supplier)
            .Include(x => x.ProductSku)
                .ThenInclude(x => x.Product)
                    .ThenInclude(x => x.BaseUnit);
        return tracking ? query : query.AsNoTracking();
    }

    private async Task<SupplierOfferResponse?> FindResponseAsync(Guid id, CancellationToken ct)
    {
        var offer = await Query().SingleOrDefaultAsync(x => x.Id == id, ct);
        if (offer is null)
            return null;
        return Response(
            offer,
            await db
                .SupplierOfferRevisions.AsNoTracking()
                .Where(x => x.SupplierOfferId == id)
                .MaxAsync(x => (int?)x.Revision, ct)
                ?? 0,
            Now
        );
    }

    private async Task<SupplierOfferPage> PageAsync(
        IQueryable<SupplierOffer> query,
        int page,
        int pageSize,
        CancellationToken ct
    )
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);
        var total = await query.CountAsync(ct);
        var offset = ((long)page - 1) * pageSize;
        if (offset > int.MaxValue)
            return new SupplierOfferPage(Array.Empty<SupplierOfferResponse>(), page, pageSize, total);

        var now = Now;
        var items = await query
            .OrderBy(x => x.ProductSku.Product.Name)
            .ThenBy(x => x.Supplier.FullName)
            .ThenBy(x => x.Supplier.UserName)
            .ThenBy(x => x.UnitPrice)
            .Skip((int)offset)
            .Take(pageSize)
            .ToListAsync(ct);
        var ids = items.Select(x => x.Id).ToArray();
        var revisions = await db
            .SupplierOfferRevisions.AsNoTracking()
            .Where(x => ids.Contains(x.SupplierOfferId))
            .GroupBy(x => x.SupplierOfferId)
            .Select(g => new { Id = g.Key, Revision = g.Max(x => x.Revision) })
            .ToDictionaryAsync(x => x.Id, x => x.Revision, ct);
        return new SupplierOfferPage(
            items.Select(x => Response(x, revisions.GetValueOrDefault(x.Id), now)).ToArray(),
            page,
            pageSize,
            total
        );
    }

    private Task<ProductSnapshot?> ActiveProductAsync(Guid skuId, CancellationToken ct) =>
        (
            from sku in db.ProductSkus.AsNoTracking()
            join product in db.Products.AsNoTracking() on sku.ProductId equals product.Id
            join unit in db.Units.AsNoTracking() on product.BaseUnitId equals unit.Id
            where sku.Id == skuId && product.Status == "Active" && unit.Status == "Active"
            select new ProductSnapshot(sku.Id, sku.Sku, product.Name, unit.Id, unit.Code, unit.Name)
        ).SingleOrDefaultAsync(ct);

    private static bool Valid(decimal price, decimal? available, DateTimeOffset? validUntil) =>
        price > 0
        && price < 1000000000000m
        && decimal.Round(price, 2) == price
        && (
            !available.HasValue
            || available.Value >= 0
                && available.Value < 10000000000000m
                && decimal.Round(available.Value, 3) == available.Value
        )
        && (!validUntil.HasValue || validUntil.Value.Offset == TimeSpan.Zero);

    private static SupplierOfferRevision Revision(
        SupplierOffer offer,
        ProductSnapshot product,
        string actor,
        DateTimeOffset now
    ) =>
        new()
        {
            SupplierOfferId = offer.Id,
            Revision = offer.Version,
            ProductSkuId = product.SkuId,
            SkuSnapshot = product.Sku,
            ProductNameSnapshot = product.Name,
            UnitNameSnapshot = product.UnitName,
            CurrencyCode = offer.CurrencyCode,
            UnitPrice = offer.UnitPrice,
            AvailableQuantity = offer.AvailableQuantity,
            ValidUntilUtc = offer.ValidUntilUtc,
            Status = offer.Status,
            ActorId = actor,
            ChangedAtUtc = now,
        };

    private static SupplierOfferResponse Response(SupplierOffer x, int revision, DateTimeOffset now) =>
        new(
            x.Id,
            x.SupplierId,
            x.Supplier.FullName ?? x.Supplier.UserName!,
            x.ProductSkuId,
            x.ProductSku.Sku,
            x.ProductSku.Product.Name,
            x.ProductSku.Product.BaseUnitId,
            x.ProductSku.Product.BaseUnit.Code,
            x.ProductSku.Product.BaseUnit.Name,
            x.CurrencyCode,
            x.UnitPrice,
            x.AvailableQuantity,
            x.ValidUntilUtc,
            x.Status,
            x.ValidUntilUtc.HasValue && x.ValidUntilUtc <= now,
            x.Version,
            revision,
            x.CreatedAtUtc,
            x.UpdatedAtUtc
        );

    private sealed record ProductSnapshot(
        Guid SkuId,
        string Sku,
        string Name,
        Guid UnitId,
        string UnitCode,
        string UnitName
    );
}

public sealed class SupplierOfferNotFoundException : Exception;

public sealed class SupplierOfferStaleException : Exception;

public sealed class SupplierOfferDuplicateException : Exception;
