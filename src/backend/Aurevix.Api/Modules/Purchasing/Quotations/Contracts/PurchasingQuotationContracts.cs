using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace Aurevix.Api.Modules.Purchasing.Quotations.Contracts;

public sealed class PurchasingQuotationRequest
{
    [Required, StringLength(128, MinimumLength = 1)]
    public string SupplierExternalId { get; init; } = string.Empty;

    [Required, StringLength(160, MinimumLength = 1)]
    public string SupplierNameSnapshot { get; init; } = string.Empty;

    [StringLength(128)]
    public string? ExternalQuotationReference { get; init; }

    public DateOnly QuotationDate { get; init; }
    public DateOnly? ValidFrom { get; init; }
    public DateOnly? ValidUntil { get; init; }

    [Required, RegularExpression("^[A-Za-z]{3}$")]
    public string CurrencyCode { get; init; } = string.Empty;

    [StringLength(2000)]
    public string? Notes { get; init; }

    [Required, MinLength(1), MaxLength(50)]
    public IReadOnlyList<PurchasingQuotationLineRequest> Lines { get; init; } = [];
}

public sealed class PurchasingQuotationLineRequest
{
    [Required, StringLength(128, MinimumLength = 1)]
    public string ProductExternalId { get; init; } = string.Empty;

    [Required, StringLength(64, MinimumLength = 1)]
    public string ProductCodeSnapshot { get; init; } = string.Empty;

    [Required, StringLength(160, MinimumLength = 1)]
    public string ProductNameSnapshot { get; init; } = string.Empty;

    [Required, StringLength(64, MinimumLength = 1)]
    public string UnitSnapshot { get; init; } = string.Empty;

    [Range(typeof(decimal), "0.001", "999999999999999.999")]
    [JsonNumberHandling(JsonNumberHandling.AllowReadingFromString)]
    public decimal QuotedQuantity { get; init; }

    [Range(typeof(decimal), "0", "99999999999999.9999")]
    [JsonNumberHandling(JsonNumberHandling.AllowReadingFromString)]
    public decimal UnitPrice { get; init; }

    [Range(typeof(decimal), "0", "999999999999999.999")]
    [JsonNumberHandling(JsonNumberHandling.AllowReadingFromString)]
    public decimal? AvailableQuantity { get; init; }
}

public sealed class PurchasingQuotationResponse
{
    public Guid Id { get; init; }
    public string Reference { get; init; } = string.Empty;
    public string SupplierExternalId { get; init; } = string.Empty;
    public string SupplierNameSnapshot { get; init; } = string.Empty;
    public string? ExternalQuotationReference { get; init; }
    public DateOnly QuotationDate { get; init; }
    public DateOnly? ValidFrom { get; init; }
    public DateOnly? ValidUntil { get; init; }
    public string CurrencyCode { get; init; } = string.Empty;
    public string? Notes { get; init; }
    public DateTimeOffset CreatedAtUtc { get; init; }
    public DateTimeOffset UpdatedAtUtc { get; init; }
    public int Revision { get; init; }
    public IReadOnlyList<PurchasingQuotationLineResponse> Lines { get; init; } = [];
}

public sealed class PurchasingQuotationLineResponse
{
    public int LineNumber { get; init; }
    public string ProductExternalId { get; init; } = string.Empty;
    public string ProductCodeSnapshot { get; init; } = string.Empty;
    public string ProductNameSnapshot { get; init; } = string.Empty;
    public string UnitSnapshot { get; init; } = string.Empty;
    [JsonNumberHandling(JsonNumberHandling.AllowReadingFromString | JsonNumberHandling.WriteAsString)]
    public decimal QuotedQuantity { get; init; }
    [JsonNumberHandling(JsonNumberHandling.AllowReadingFromString | JsonNumberHandling.WriteAsString)]
    public decimal UnitPrice { get; init; }
    [JsonNumberHandling(JsonNumberHandling.AllowReadingFromString | JsonNumberHandling.WriteAsString)]
    public decimal? AvailableQuantity { get; init; }
}

public sealed class PurchasingQuotationHistoryResponse
{
    public int Revision { get; init; }
    public string SupplierExternalId { get; init; } = string.Empty;
    public string SupplierNameSnapshot { get; init; } = string.Empty;
    public string? ExternalQuotationReference { get; init; }
    public DateOnly QuotationDate { get; init; }
    public DateOnly? ValidFrom { get; init; }
    public DateOnly? ValidUntil { get; init; }
    public string CurrencyCode { get; init; } = string.Empty;
    public string? Notes { get; init; }
    public string ChangedByUsername { get; init; } = string.Empty;
    public DateTimeOffset ChangedAtUtc { get; init; }
    public IReadOnlyList<PurchasingQuotationLineResponse> Lines { get; init; } = [];
}
