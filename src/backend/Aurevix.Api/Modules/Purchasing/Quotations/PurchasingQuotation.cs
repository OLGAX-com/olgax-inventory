namespace Aurevix.Api.Modules.Purchasing.Quotations;

/// <summary>A Purchasing-owned capture of values entered from an externally received supplier quotation.</summary>
public sealed class PurchasingQuotation
{
    public Guid Id { get; set; }
    public string Reference { get; set; } = string.Empty;
    public string SupplierExternalId { get; set; } = string.Empty;
    public string SupplierNameSnapshot { get; set; } = string.Empty;
    public string? ExternalQuotationReference { get; set; }
    public DateOnly QuotationDate { get; set; }
    public DateOnly? ValidFrom { get; set; }
    public DateOnly? ValidUntil { get; set; }
    public string CurrencyCode { get; set; } = string.Empty;
    public string? Notes { get; set; }
    public string CreatedByUserId { get; set; } = string.Empty;
    public DateTimeOffset CreatedAtUtc { get; set; }
    public DateTimeOffset UpdatedAtUtc { get; set; }
    public int Revision { get; set; }
    public List<PurchasingQuotationLine> Lines { get; set; } = [];
}

public sealed class PurchasingQuotationLine
{
    public Guid Id { get; set; }
    public Guid PurchasingQuotationId { get; set; }
    public PurchasingQuotation? Quotation { get; set; }
    public int LineNumber { get; set; }
    public string ProductExternalId { get; set; } = string.Empty;
    public string ProductCodeSnapshot { get; set; } = string.Empty;
    public string ProductNameSnapshot { get; set; } = string.Empty;
    public string UnitSnapshot { get; set; } = string.Empty;
    public decimal QuotedQuantity { get; set; }
    public decimal UnitPrice { get; set; }
    public decimal? AvailableQuantity { get; set; }
}

/// <summary>Append-only snapshot of the Purchasing record, not a claim about Supplier-issued revision semantics.</summary>
public sealed class PurchasingQuotationHistory
{
    public Guid Id { get; set; }
    public Guid PurchasingQuotationId { get; set; }
    public PurchasingQuotation? Quotation { get; set; }
    public int Revision { get; set; }
    public string SupplierExternalId { get; set; } = string.Empty;
    public string SupplierNameSnapshot { get; set; } = string.Empty;
    public string? ExternalQuotationReference { get; set; }
    public DateOnly QuotationDate { get; set; }
    public DateOnly? ValidFrom { get; set; }
    public DateOnly? ValidUntil { get; set; }
    public string CurrencyCode { get; set; } = string.Empty;
    public string? Notes { get; set; }
    public string ChangedByUserId { get; set; } = string.Empty;
    public string ChangedByUsernameSnapshot { get; set; } = string.Empty;
    public DateTimeOffset ChangedAtUtc { get; set; }
    public List<PurchasingQuotationHistoryLine> Lines { get; set; } = [];
}

public sealed class PurchasingQuotationHistoryLine
{
    public Guid Id { get; set; }
    public Guid PurchasingQuotationHistoryId { get; set; }
    public PurchasingQuotationHistory? History { get; set; }
    public int LineNumber { get; set; }
    public string ProductExternalId { get; set; } = string.Empty;
    public string ProductCodeSnapshot { get; set; } = string.Empty;
    public string ProductNameSnapshot { get; set; } = string.Empty;
    public string UnitSnapshot { get; set; } = string.Empty;
    public decimal QuotedQuantity { get; set; }
    public decimal UnitPrice { get; set; }
    public decimal? AvailableQuantity { get; set; }
}
