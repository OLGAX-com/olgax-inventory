namespace Aurevix.Api.Modules.Purchasing.Preferences;

/// <summary>Purchasing-only display and workflow preferences for one authenticated user.</summary>
public sealed class PurchasingUserPreference
{
    public Guid Id { get; set; }
    public string UserId { get; set; } = string.Empty;
    public string DefaultScreen { get; set; } = "P01";
    public string DisplayDensity { get; set; } = "comfortable";
    public string DefaultSearchText { get; set; } = string.Empty;
    public int DefaultReportPeriodDays { get; set; } = 90;
    public bool NotifyOnSupplierResponses { get; set; }
    public bool NotifyOnDeliveryUpdates { get; set; }
    public bool NotifyOnInvoiceUpdates { get; set; }
    public DateTimeOffset UpdatedAtUtc { get; set; }
    public int Revision { get; set; }
}
