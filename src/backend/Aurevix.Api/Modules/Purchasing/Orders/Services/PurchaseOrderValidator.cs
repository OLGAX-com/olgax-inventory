using System.Globalization;
using Aurevix.Api.Modules.Purchasing.Orders.Contracts;

namespace Aurevix.Api.Modules.Purchasing.Orders;

public sealed class PurchaseOrderValidationException(IDictionary<string, string[]> errors) : Exception
{
    public IDictionary<string, string[]> Errors { get; } = errors;
}

/// <summary>A draft request that passed every rule, with its IDs replaced by the current reference records.</summary>
public sealed record ValidatedDraft(
    SupplierChoice Supplier,
    WarehouseChoice Warehouse,
    IReadOnlyList<ValidatedDraftLine> Lines,
    string? Notes
);

public sealed record ValidatedDraftLine(ProductChoice Product, int Quantity);

/// <summary>
/// Business rules for creating or editing a draft. The browser checks the same rules first in
/// drafts.ts, but a request can also come from outside the browser, so the server must check again.
/// </summary>
public static class PurchaseOrderValidator
{
    /// <summary>Returns the checked draft, or throws one exception that lists every invalid field.</summary>
    public static ValidatedDraft Validate(
        DraftPurchaseOrderRequest request,
        IPurchasingReferenceCatalog references,
        DateOnly today
    )
    {
        var errors = new Dictionary<string, string[]>();

        if (!references.TryGetSupplier(request.SupplierId, out var supplier))
            errors["supplierId"] = ["Select an active supplier."];
        if (!references.TryGetWarehouse(request.WarehouseId, out var warehouse))
            errors["warehouseId"] = ["Select an active warehouse."];
        // Only new input is checked. Older drafts keep their saved date and can still be opened and corrected.
        if (request.ExpectedDeliveryDate < today)
            errors["expectedDeliveryDate"] = ["Expected delivery date cannot be in the past."];
        var lines = ValidateLines(request.Lines, references, errors);
        if (request.Notes?.Length > PurchaseOrderLimits.MaximumNotesLength)
            errors["notes"] = [$"Notes may not exceed {Format(PurchaseOrderLimits.MaximumNotesLength)} characters."];

        if (errors.Count > 0)
            throw new PurchaseOrderValidationException(errors);
        return new ValidatedDraft(supplier, warehouse, lines, CleanNotes(request.Notes));
    }

    private static List<ValidatedDraftLine> ValidateLines(
        IReadOnlyList<DraftPurchaseOrderLineRequest>? lines,
        IPurchasingReferenceCatalog references,
        Dictionary<string, string[]> errors
    )
    {
        if (lines is null || lines.Count is < 1 or > PurchaseOrderLimits.MaximumLines)
            errors["lines"] = [$"Add between 1 and {PurchaseOrderLimits.MaximumLines} product lines."];

        var validLines = new List<ValidatedDraftLine>();
        // An order can be issued only when each product appears once, so stop duplicates before saving.
        var productIds = new HashSet<string>();
        for (var index = 0; index < (lines?.Count ?? 0); index++)
        {
            var line = lines![index];
            if (line.Quantity is < PurchaseOrderLimits.MinimumQuantity or > PurchaseOrderLimits.MaximumQuantity)
                errors[$"lines[{index}].quantity"] =
                [
                    $"Quantity must be between {PurchaseOrderLimits.MinimumQuantity} and {Format(PurchaseOrderLimits.MaximumQuantity)}.",
                ];

            if (!references.TryGetProduct(line.ProductId, out var product))
                errors[$"lines[{index}].productId"] = ["Select an active product."];
            else if (!productIds.Add(product.Id))
                errors[$"lines[{index}].productId"] =
                [
                    "This product is already in the order. Use one line for each product.",
                ];
            else
                validLines.Add(new ValidatedDraftLine(product, line.Quantity));
        }
        return validLines;
    }

    private static string? CleanNotes(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    // 1000000 is shown as 1,000,000 on every server, whatever its regional settings are.
    private static string Format(int value) => value.ToString("N0", CultureInfo.InvariantCulture);
}
