using System.Text.RegularExpressions;
using Aurevix.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Admin.MasterData;

/// <summary>Rules for saving a product. Each method returns the first problem, or null when all is well.</summary>
public sealed class ProductValidator(ApplicationDbContext database)
{
    public async Task<string?> FindErrorAsync(ProductRequest request, Guid? id, CancellationToken ct) =>
        FindFieldError(request)
        ?? await FindReferenceErrorAsync(request, ct)
        ?? FindVariantError(request)
        ?? await FindSkuErrorAsync(request, id, ct);

    public static string? FindFieldError(ProductRequest request) =>
        string.IsNullOrWhiteSpace(request.Name)
        || request.Name.Trim().Length > MasterDataLimits.NameLength
        || !IsValidSku(request.Sku)
        || request.Packaging?.Length > MasterDataLimits.PackagingLength
        || request.Status is not (MasterDataStatus.Active or MasterDataStatus.Inactive)
            ? "Check product name, SKU, packaging and status."
            : null;

    public static string? FindVariantError(ProductRequest request)
    {
        var variants = request.Variants ?? [];
        if (
            variants.Count > MasterDataLimits.VariantsPerProduct
            || !variants.All(IsValidVariant)
            || HasDuplicates(variants.Select(variant => variant!.Size))
        )
            return "Check the product variants.";
        return HasDuplicates(RequestedSkus(request)) ? "Product and variant SKUs must be unique." : null;
    }

    private static bool IsValidVariant(ProductVariantRequest? variant) =>
        variant is not null
        && !string.IsNullOrWhiteSpace(variant.Size)
        && variant.Size.Trim().Length <= MasterDataLimits.VariantSizeLength
        && IsValidSku(variant.Sku)
        && !(variant.Barcode?.Length > MasterDataLimits.VariantBarcodeLength)
        && !MasterDataText.HasLineBreak(variant.Barcode);

    private static bool IsValidSku(string? sku) =>
        sku is { Length: > 0 and <= MasterDataLimits.SkuLength }
        && Regex.IsMatch(sku.Trim(), MasterDataLimits.SkuPattern);

    private static IEnumerable<string> RequestedSkus(ProductRequest request) =>
        (request.Variants ?? []).Select(variant => variant!.Sku).Prepend(request.Sku);

    private static bool HasDuplicates(IEnumerable<string> values)
    {
        var seen = new HashSet<string>();
        return values.Any(value => !seen.Add(MasterDataText.Normalize(value)));
    }

    private async Task<string?> FindReferenceErrorAsync(ProductRequest request, CancellationToken ct)
    {
        const string active = MasterDataStatus.Active;
        if (
            !await database.Categories.AnyAsync(x => x.Id == request.CategoryId && x.Status == active, ct)
            || !await database.Units.AnyAsync(x => x.Id == request.BaseUnitId && x.Status == active, ct)
        )
            return "Choose an active category and base unit.";
        return
            request.BrandId is { } brandId
            && !await database.Brands.AnyAsync(x => x.Id == brandId && x.Status == active, ct)
            ? "Choose an active brand."
            : null;
    }

    private async Task<string?> FindSkuErrorAsync(ProductRequest request, Guid? id, CancellationToken ct)
    {
        var skus = RequestedSkus(request).Select(MasterDataText.Normalize).ToArray();
        return await database.ProductSkus.AnyAsync(x => x.ProductId != id && skus.Contains(x.NormalizedSku), ct)
            ? "A product or variant already uses one of these SKUs."
            : null;
    }
}
