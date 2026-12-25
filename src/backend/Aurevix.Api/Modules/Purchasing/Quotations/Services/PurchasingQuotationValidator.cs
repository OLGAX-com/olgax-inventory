using System.Globalization;
using Aurevix.Api.Modules.Purchasing.Quotations.Contracts;

namespace Aurevix.Api.Modules.Purchasing.Quotations;

public sealed class PurchasingQuotationValidationException(IDictionary<string, string[]> errors) : Exception
{
    public IDictionary<string, string[]> Errors { get; } = errors;
}

/// <summary>A quotation request that passed every rule, with extra spaces removed from its text.</summary>
public sealed record ValidatedQuotation(
    string SupplierExternalId,
    string SupplierName,
    string? ExternalQuotationReference,
    DateOnly QuotationDate,
    DateOnly? ValidFrom,
    DateOnly? ValidUntil,
    string CurrencyCode,
    string? Notes,
    IReadOnlyList<PurchasingQuotationLineRequest> Lines
);

/// <summary>Business rules for recording or editing a supplier quotation.</summary>
public static class PurchasingQuotationValidator
{
    /// <summary>Returns the checked quotation, or throws one exception that lists every invalid field.</summary>
    public static ValidatedQuotation Validate(PurchasingQuotationRequest request)
    {
        var errors = new Dictionary<string, string[]>();
        var supplierId = request.SupplierExternalId.Trim();
        var supplierName = request.SupplierNameSnapshot.Trim();
        var currency = request.CurrencyCode.Trim().ToUpperInvariant();

        if (!HasValidLength(supplierId, PurchasingQuotationLimits.MaximumExternalIdLength))
            errors["supplierExternalId"] = ["Enter a valid external Supplier identifier."];
        if (!HasValidLength(supplierName, PurchasingQuotationLimits.MaximumNameLength))
            errors["supplierNameSnapshot"] = ["Enter the Supplier name as shown on the source quotation."];
        // A missing date arrives as 0001-01-01, because DateOnly cannot be null here.
        if (request.QuotationDate == DateOnly.MinValue)
            errors["quotationDate"] = ["Enter the date shown on the source quotation."];
        if (request.ValidFrom.HasValue && request.ValidUntil.HasValue && request.ValidUntil < request.ValidFrom)
            errors["validUntil"] = ["The validity end date must be on or after its start date."];
        if (request.ExternalQuotationReference?.Length > PurchasingQuotationLimits.MaximumExternalIdLength)
            errors["externalQuotationReference"] =
            [
                $"The external quotation reference may not exceed {PurchasingQuotationLimits.MaximumExternalIdLength} characters.",
            ];
        if (currency.Length != PurchasingQuotationLimits.CurrencyCodeLength || !currency.All(char.IsAsciiLetter))
            errors["currencyCode"] = ["Enter a three-letter currency code."];
        if (request.Notes?.Length > PurchasingQuotationLimits.MaximumNotesLength)
            errors["notes"] =
            [
                $"Notes may not exceed {PurchasingQuotationLimits.MaximumNotesLength.ToString("N0", CultureInfo.InvariantCulture)} characters.",
            ];
        if (request.Lines is null || request.Lines.Count is < 1 or > PurchasingQuotationLimits.MaximumLines)
            errors["lines"] = [$"Add between 1 and {PurchasingQuotationLimits.MaximumLines} quoted product lines."];
        ValidateLines(request.Lines ?? [], errors);

        if (errors.Count > 0)
            throw new PurchasingQuotationValidationException(errors);
        return new ValidatedQuotation(
            supplierId,
            supplierName,
            TrimToNull(request.ExternalQuotationReference),
            request.QuotationDate,
            request.ValidFrom,
            request.ValidUntil,
            currency,
            TrimToNull(request.Notes),
            request.Lines!
        );
    }

    private static void ValidateLines(
        IReadOnlyList<PurchasingQuotationLineRequest> lines,
        Dictionary<string, string[]> errors
    )
    {
        var productUnits = new HashSet<(string ProductId, string Unit)>();
        for (var index = 0; index < lines.Count; index++)
        {
            var line = lines[index];
            var prefix = $"lines[{index}]";
            var productId = line.ProductExternalId.Trim();
            var unit = line.UnitSnapshot.Trim();

            if (!HasValidLength(productId, PurchasingQuotationLimits.MaximumExternalIdLength))
                errors[$"{prefix}.productExternalId"] =
                [
                    "Enter the external product identifier from the source quotation.",
                ];
            if (!HasValidLength(line.ProductCodeSnapshot.Trim(), PurchasingQuotationLimits.MaximumCodeLength))
                errors[$"{prefix}.productCodeSnapshot"] = ["Enter the product code shown on the source quotation."];
            if (!HasValidLength(line.ProductNameSnapshot.Trim(), PurchasingQuotationLimits.MaximumNameLength))
                errors[$"{prefix}.productNameSnapshot"] = ["Enter the product name shown on the source quotation."];
            if (!HasValidLength(unit, PurchasingQuotationLimits.MaximumCodeLength))
                errors[$"{prefix}.unitSnapshot"] = ["Enter the quoted unit."];

            if (line.QuotedQuantity <= 0 || !IsValidQuantity(line.QuotedQuantity))
                errors[$"{prefix}.quotedQuantity"] =
                [
                    "Quoted quantity must be positive and use no more than three decimal places.",
                ];
            if (!IsValidUnitPrice(line.UnitPrice))
                errors[$"{prefix}.unitPrice"] =
                [
                    "Unit price must be non-negative and use no more than four decimal places.",
                ];
            if (line.AvailableQuantity.HasValue && !IsValidQuantity(line.AvailableQuantity.Value))
                errors[$"{prefix}.availableQuantity"] =
                [
                    "Availability must be non-negative and use no more than three decimal places.",
                ];

            // The same product may be quoted per kg and per box, so only the pair must be unique.
            var productUnit = (productId.ToUpperInvariant(), unit.ToUpperInvariant());
            if (productId.Length > 0 && unit.Length > 0 && !productUnits.Add(productUnit))
                errors[$"{prefix}.productExternalId"] = ["A product and unit may appear only once in a quotation."];
        }
    }

    private static bool HasValidLength(string value, int maximum) => value.Length > 0 && value.Length <= maximum;

    // The database would silently round extra decimal places, so they are rejected here.
    private static bool IsValidQuantity(decimal value) =>
        value is >= 0 and <= PurchasingQuotationLimits.MaximumQuantity
        && decimal.Round(value, PurchasingQuotationLimits.QuantityDecimalPlaces) == value;

    private static bool IsValidUnitPrice(decimal value) =>
        value is >= 0 and <= PurchasingQuotationLimits.MaximumUnitPrice
        && decimal.Round(value, PurchasingQuotationLimits.PriceDecimalPlaces) == value;

    private static string? TrimToNull(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
