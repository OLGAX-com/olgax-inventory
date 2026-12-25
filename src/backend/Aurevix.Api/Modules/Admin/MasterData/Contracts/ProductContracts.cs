using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace Aurevix.Api.Modules.Admin.MasterData;

public sealed record ProductVariantRequest([Required] string Size, [Required] string Sku, string? Barcode);

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record ProductRequest(
    [Required] string Name,
    [Required] string Sku,
    Guid CategoryId,
    Guid? BrandId,
    Guid BaseUnitId,
    string? Packaging,
    [Required] string Status,
    IReadOnlyList<ProductVariantRequest?>? Variants,
    int Version = 0
);

public sealed record ProductVariantResponse(string Size, string Sku, string Barcode);

public sealed record ProductResponse(
    Guid Id,
    string Name,
    string Sku,
    Guid CategoryId,
    Guid? BrandId,
    Guid BaseUnitId,
    string Packaging,
    string Status,
    IReadOnlyList<ProductVariantResponse> Variants,
    int Version
)
{
    /// <param name="skus">The SKUs of this product: one for the product itself and one per variant.</param>
    public static ProductResponse From(Product product, IEnumerable<ProductSku> skus)
    {
        // Guid.Empty stands for the product itself, because it has no variant ID.
        var skuByVariant = skus.ToDictionary(sku => sku.VariantId ?? Guid.Empty, sku => sku.Sku);
        return new(
            product.Id,
            product.Name,
            skuByVariant.GetValueOrDefault(Guid.Empty, ""),
            product.CategoryId,
            product.BrandId,
            product.BaseUnitId,
            product.Packaging,
            product.Status,
            product
                .Variants.OrderBy(variant => variant.Size)
                .Select(variant => new ProductVariantResponse(
                    variant.Size,
                    skuByVariant.GetValueOrDefault(variant.Id, ""),
                    variant.Barcode
                ))
                .ToArray(),
            product.Version
        );
    }
}

public sealed record OptionResponse(Guid Id, string Name);

public sealed record CatalogResponse(
    IReadOnlyList<ProductResponse> Products,
    IReadOnlyList<ReferenceResponse> Categories,
    IReadOnlyList<ReferenceResponse> Brands,
    IReadOnlyList<OptionResponse> Suppliers,
    IReadOnlyList<ReferenceResponse> Units
);
