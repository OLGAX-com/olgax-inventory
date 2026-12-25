using System.Globalization;

namespace Aurevix.Api.Modules.Supplier;

public static class SupplierProposalRules
{
    public const string Draft = "Draft";
    public const string PendingReview = "Pending review";
    public const string RevisionAsked = "Revision asked";

    public static readonly IReadOnlyList<string> Decisions = ["Approved", RevisionAsked, "Rejected"];

    public static bool CanEdit(string status) => status is Draft or RevisionAsked;

    public static bool AreValidLines(IReadOnlyCollection<SupplierProposalLineInput> lines) =>
        lines.Count <= SupplierLimits.Lines
        && lines.All(line =>
            line.ProductSkuId != Guid.Empty
            && line.ProposedOrderQuantity > 0
            && line.MinimumOrderQuantity > 0
            && SupplierLimits.IsValidPrice(line.UnitPrice)
            && SupplierLimits.IsValidAvailability(line.AvailableQuantity)
        )
        && lines.Select(line => line.ProductSkuId).Distinct().Count() == lines.Count;

    /// <summary>
    /// A draft needs only a name. A submitted proposal also needs category, description, price and minimum
    /// order. The fields are text, because a draft can keep them empty.
    /// </summary>
    public static bool IsValidOffer(Offer o, bool submit)
    {
        static bool Whole(string s, int min) =>
            int.TryParse(s, NumberStyles.None, CultureInfo.InvariantCulture, out var n) && n >= min;
        if (string.IsNullOrWhiteSpace(o.Name))
            return false;
        if (
            submit
            && (
                string.IsNullOrWhiteSpace(o.Category)
                || string.IsNullOrWhiteSpace(o.Description)
                || string.IsNullOrWhiteSpace(o.Price)
                || string.IsNullOrWhiteSpace(o.Moq)
            )
        )
            return false;
        if (
            o.Price.Length > 0
            && (
                !decimal.TryParse(o.Price, NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out var amount)
                || !SupplierLimits.IsValidPrice(amount)
            )
        )
            return false;
        return (o.Moq.Length == 0 || Whole(o.Moq, 1)) && (o.Stock.Length == 0 || Whole(o.Stock, 0));
    }
}
