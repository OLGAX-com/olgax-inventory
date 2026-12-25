using System.ComponentModel.DataAnnotations;

namespace Aurevix.Api.Modules.Purchasing.Preferences.Contracts;

public sealed class PurchasingPreferenceRequest
{
    [Required]
    public string DefaultScreen { get; init; } = PurchasingPreferenceOptions.DefaultScreen;

    [Required]
    public string DisplayDensity { get; init; } = PurchasingPreferenceOptions.ComfortableDensity;

    [StringLength(PurchasingPreferenceOptions.MaximumSearchTextLength)]
    public string? DefaultSearchText { get; init; }

    // PurchasingPreferenceService checks this value against the offered options.
    public int DefaultReportPeriodDays { get; init; } = PurchasingPreferenceOptions.DefaultReportPeriodDays;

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
    int Revision
);
