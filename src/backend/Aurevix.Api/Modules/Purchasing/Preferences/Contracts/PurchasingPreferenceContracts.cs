using System.ComponentModel.DataAnnotations;

namespace Aurevix.Api.Modules.Purchasing.Preferences.Contracts;

public sealed class PurchasingPreferenceRequest
{
    [Required]
    public string DefaultScreen { get; init; } = "P01";

    [Required]
    public string DisplayDensity { get; init; } = "comfortable";

    [StringLength(128)]
    public string? DefaultSearchText { get; init; }

    [Range(30, 365)]
    public int DefaultReportPeriodDays { get; init; } = 90;

    public bool NotifyOnSupplierResponses { get; init; }
    public bool NotifyOnDeliveryUpdates { get; init; }
    public bool NotifyOnInvoiceUpdates { get; init; }

    [Range(0, int.MaxValue)]
    public int Revision { get; init; }
}

public sealed record PurchasingPreferenceResponse(
    string DefaultScreen,
    string DisplayDensity,
    string DefaultSearchText,
    int DefaultReportPeriodDays,
    bool NotifyOnSupplierResponses,
    bool NotifyOnDeliveryUpdates,
    bool NotifyOnInvoiceUpdates,
    DateTimeOffset? UpdatedAtUtc,
    int Revision);
