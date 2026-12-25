namespace Aurevix.Api.Modules.Purchasing.Orders;

/// <summary>
/// Limits for draft purchase orders. The browser shows the same limits from purchaseOrderLimits.ts,
/// so change both files together. The server always checks them again.
/// </summary>
public static class PurchaseOrderLimits
{
    public const int MaximumLines = 50;
    public const int MinimumQuantity = 1;
    public const int MaximumQuantity = 1_000_000;

    // These lengths are also column sizes in the database. A higher value needs a new migration.
    public const int MaximumNotesLength = 2000;
    public const int MaximumReferenceIdLength = 128;
}
