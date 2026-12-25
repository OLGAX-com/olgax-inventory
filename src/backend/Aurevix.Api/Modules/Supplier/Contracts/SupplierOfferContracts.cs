using System.ComponentModel.DataAnnotations;

namespace Aurevix.Api.Modules.Supplier;

public sealed record SupplierOfferInput(
    Guid ProductSkuId,
    [Range(typeof(decimal), "0.01", "999999999999.99")] decimal UnitPrice,
    [Range(typeof(decimal), "0", "9999999999999.999")] decimal? AvailableQuantity,
    DateTimeOffset? ValidUntilUtc
);

public sealed record SupplierOfferUpdateInput(
    [Range(1, int.MaxValue)] int Version,
    Guid ProductSkuId,
    [Range(typeof(decimal), "0.01", "999999999999.99")] decimal UnitPrice,
    [Range(typeof(decimal), "0", "9999999999999.999")] decimal? AvailableQuantity,
    DateTimeOffset? ValidUntilUtc
);

public sealed record SupplierOfferWithdrawInput([Range(1, int.MaxValue)] int Version);

public sealed record SupplierOfferProductResponse(
    Guid ProductSkuId,
    Guid? VariantId,
    string Sku,
    string ProductName,
    Guid UnitId,
    string UnitCode,
    string UnitName
);

public sealed record SupplierOfferResponse(
    Guid Id,
    string SupplierId,
    string SupplierName,
    Guid ProductSkuId,
    string Sku,
    string ProductName,
    Guid UnitId,
    string UnitCode,
    string UnitName,
    string CurrencyCode,
    decimal UnitPrice,
    decimal? AvailableQuantity,
    DateTimeOffset? ValidUntilUtc,
    string Status,
    bool IsExpired,
    int Version,
    int Revision,
    DateTimeOffset CreatedAtUtc,
    DateTimeOffset UpdatedAtUtc
);

public sealed record SupplierOfferRevisionResponse(
    int Revision,
    Guid ProductSkuId,
    string Sku,
    string ProductName,
    string UnitName,
    string CurrencyCode,
    decimal UnitPrice,
    decimal? AvailableQuantity,
    DateTimeOffset? ValidUntilUtc,
    string Status,
    string ActorId,
    string ActorName,
    DateTimeOffset ChangedAtUtc
);

public sealed record SupplierOfferPage(IReadOnlyList<SupplierOfferResponse> Items, int Page, int PageSize, int Total);
