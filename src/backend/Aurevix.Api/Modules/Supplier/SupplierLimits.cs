namespace Aurevix.Api.Modules.Supplier;

/// <summary>The largest values the supplier tables can store. The price and quantity columns are decimal.</summary>
public static class SupplierLimits
{
    public const int Lines = 50;
    public const int NoteLength = 500;

    private const decimal PriceLimit = 1_000_000_000_000m;
    private const decimal QuantityLimit = 10_000_000_000_000m;

    /// <summary>Prices are in LKR with two decimal places.</summary>
    public static bool IsValidPrice(decimal price) =>
        price > 0 && price < PriceLimit && decimal.Round(price, 2) == price;

    /// <summary>A supplier may leave the available quantity empty. It has up to three decimal places.</summary>
    public static bool IsValidAvailability(decimal? quantity) =>
        quantity is null || (quantity >= 0 && quantity < QuantityLimit && decimal.Round(quantity.Value, 3) == quantity);
}
