namespace Aurevix.Api.Modules.Purchasing.Quotations;

/// <summary>
/// Limits for recorded supplier quotations. The browser shows the same line and note limits from
/// purchaseOrderLimits.ts, so change both files together.
/// </summary>
public static class PurchasingQuotationLimits
{
    public const int MaximumLines = 50;
    public const int CurrencyCodeLength = 3;

    // These lengths are also column sizes in the database. A higher value needs a new migration.
    public const int MaximumNotesLength = 2000;
    public const int MaximumExternalIdLength = 128;
    public const int MaximumNameLength = 160;
    public const int MaximumCodeLength = 64;

    // decimal(18,3) and decimal(18,4) columns. Text values are needed because attributes cannot hold a decimal.
    public const int QuantityDecimalPlaces = 3;
    public const int PriceDecimalPlaces = 4;
    public const string MinimumQuantityText = "0.001";
    public const string MaximumQuantityText = "999999999999999.999";
    public const string MaximumUnitPriceText = "99999999999999.9999";
    public const decimal MaximumQuantity = 999999999999999.999m;
    public const decimal MaximumUnitPrice = 99999999999999.9999m;
}
