using Aurevix.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Admin.MasterData;

/// <summary>
/// Saves the variants and SKUs of one product.
/// Stock, orders and supplier offers point to the ID of a SKU row, so an edit must change the
/// existing rows. Deleting and adding them again would break those links.
/// The caller owns the transaction.
/// </summary>
public sealed class ProductVariantService(ApplicationDbContext database)
{
    public async Task SaveAsync(Product product, ProductRequest request, CancellationToken ct)
    {
        var skus = await database.ProductSkus.Where(x => x.ProductId == product.Id).ToListAsync(ct);
        var productSku = skus.SingleOrDefault(x => x.VariantId is null);
        var requested = (request.Variants ?? []).Select(variant => variant!).ToArray();
        var kept = MatchExistingVariants(requested, product.Variants, skus);

        foreach (var variant in product.Variants.Except(kept.Values).ToArray())
        {
            database.ProductSkus.RemoveRange(skus.Where(x => x.VariantId == variant.Id));
            database.ProductVariants.Remove(variant);
        }
        await ReleaseChangedNamesAsync(request.Sku, productSku, kept, skus, ct);

        SetSku(productSku ?? AddSku(product.Id, null), request.Sku);
        foreach (var input in requested)
        {
            var sku = kept.TryGetValue(input, out var variant)
                ? skus.Single(x => x.VariantId == variant.Id)
                : AddSku(product.Id, (variant = AddVariant(product.Id)).Id);
            SetSku(sku, input.Sku);
            variant.Size = MasterDataText.Clean(input.Size);
            variant.NormalizedSize = MasterDataText.Normalize(input.Size);
            variant.Barcode = MasterDataText.Clean(input.Barcode);
        }
        await database.SaveChangesAsync(ct);
    }

    /// <summary>
    /// Finds the saved variant that each form row describes. The same SKU is the best match, because
    /// stock belongs to the SKU. A row with a new SKU is matched by its size.
    /// </summary>
    public static Dictionary<ProductVariantRequest, ProductVariant> MatchExistingVariants(
        IReadOnlyCollection<ProductVariantRequest> requested,
        IEnumerable<ProductVariant> saved,
        IReadOnlyCollection<ProductSku> skus
    )
    {
        var remaining = saved.ToList();
        // Two rows are never the same row, even when their text is equal.
        var matches = new Dictionary<ProductVariantRequest, ProductVariant>(ReferenceEqualityComparer.Instance);

        MatchBy(
            input => MasterDataText.Normalize(input.Sku),
            variant => skus.SingleOrDefault(x => x.VariantId == variant.Id)?.NormalizedSku
        );
        MatchBy(input => MasterDataText.Normalize(input.Size), variant => variant.NormalizedSize);
        return matches;

        void MatchBy(Func<ProductVariantRequest, string> requestKey, Func<ProductVariant, string?> savedKey)
        {
            foreach (var input in requested.Where(input => !matches.ContainsKey(input)))
            {
                var match = remaining.Find(variant => savedKey(variant) == requestKey(input));
                if (match is null)
                    continue;
                matches[input] = match;
                remaining.Remove(match);
            }
        }
    }

    /// <summary>
    /// SKUs and sizes are unique in the database. When two rows swap them, the first update would
    /// clash with the second row. A temporary unique value on every changed row prevents that.
    /// </summary>
    private async Task ReleaseChangedNamesAsync(
        string requestedSku,
        ProductSku? productSku,
        Dictionary<ProductVariantRequest, ProductVariant> kept,
        IReadOnlyCollection<ProductSku> skus,
        CancellationToken ct
    )
    {
        if (productSku is not null)
            ReleaseSku(productSku, requestedSku);
        foreach (var (input, variant) in kept)
        {
            ReleaseSku(skus.Single(x => x.VariantId == variant.Id), input.Sku);
            if (variant.NormalizedSize != MasterDataText.Normalize(input.Size))
                variant.NormalizedSize = variant.Id.ToString("N");
        }
        await database.SaveChangesAsync(ct);

        static void ReleaseSku(ProductSku row, string newSku)
        {
            if (row.NormalizedSku != MasterDataText.Normalize(newSku))
                row.NormalizedSku = row.Id.ToString("N");
        }
    }

    private static void SetSku(ProductSku row, string sku)
    {
        row.Sku = sku.Trim();
        row.NormalizedSku = MasterDataText.Normalize(sku);
    }

    private ProductSku AddSku(Guid productId, Guid? variantId)
    {
        var row = new ProductSku
        {
            Id = Guid.NewGuid(),
            ProductId = productId,
            VariantId = variantId,
        };
        database.ProductSkus.Add(row);
        return row;
    }

    private ProductVariant AddVariant(Guid productId)
    {
        var row = new ProductVariant { Id = Guid.NewGuid(), ProductId = productId };
        database.ProductVariants.Add(row);
        return row;
    }
}
