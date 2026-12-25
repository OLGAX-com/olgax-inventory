namespace Aurevix.Api.Modules.Supplier;

public static class SupplierOfferRules
{
    /// <summary>Returns the first problem of an offer as a message for the supplier, or null.</summary>
    public static string? FindProblem(decimal price, decimal? available, DateTimeOffset? validUntil, DateTimeOffset now)
    {
        if (!SupplierLimits.IsValidPrice(price))
            return "Unit price must be positive LKR with no more than two decimal places.";
        if (!SupplierLimits.IsValidAvailability(available))
            return "Availability must be nonnegative and use no more than three decimal places.";
        if (validUntil.HasValue && (validUntil.Value.Offset != TimeSpan.Zero || validUntil.Value <= now))
            return "Expiry must be a future UTC timestamp.";
        return null;
    }
}
