using Aurevix.Api.Data;
using Aurevix.Api.Modules.Purchasing.Preferences.Contracts;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Purchasing.Preferences;

public sealed class PurchasingPreferenceService(ApplicationDbContext database, TimeProvider clock)
{
    private static readonly HashSet<string> SupportedScreens = ["P01", "P03", "P06", "P08"];
    private static readonly HashSet<int> SupportedReportPeriods = [30, 90, 180, 365];

    public async Task<PurchasingPreferenceResponse> GetAsync(string userId, CancellationToken cancellationToken)
    {
        var preference = await database.PurchasingUserPreferences.AsNoTracking()
            .SingleOrDefaultAsync(item => item.UserId == userId, cancellationToken);
        return preference is null ? Defaults() : ToResponse(preference);
    }

    public async Task<PurchasingPreferenceResponse> SaveAsync(string userId, PurchasingPreferenceRequest request,
        CancellationToken cancellationToken)
    {
        var errors = Validate(request);
        if (errors.Count > 0) throw new PurchasingPreferenceValidationException(errors);

        var preference = await database.PurchasingUserPreferences
            .SingleOrDefaultAsync(item => item.UserId == userId, cancellationToken);
        if (preference is null)
        {
            if (request.Revision != 0) throw new DbUpdateConcurrencyException("Preferences changed; reload before saving.");
            preference = new PurchasingUserPreference { Id = Guid.NewGuid(), UserId = userId, Revision = 1 };
            database.PurchasingUserPreferences.Add(preference);
        }
        else
        {
            if (preference.Revision != request.Revision)
                throw new DbUpdateConcurrencyException("Preferences changed; reload before saving.");
            preference.Revision++;
        }

        preference.DefaultScreen = request.DefaultScreen;
        preference.DisplayDensity = request.DisplayDensity;
        preference.DefaultSearchText = request.DefaultSearchText?.Trim() ?? string.Empty;
        preference.DefaultReportPeriodDays = request.DefaultReportPeriodDays;
        preference.NotifyOnSupplierResponses = request.NotifyOnSupplierResponses;
        preference.NotifyOnDeliveryUpdates = request.NotifyOnDeliveryUpdates;
        preference.NotifyOnInvoiceUpdates = request.NotifyOnInvoiceUpdates;
        preference.UpdatedAtUtc = clock.GetUtcNow().ToUniversalTime();

        await database.SaveChangesAsync(cancellationToken);
        return ToResponse(preference);
    }

    private static Dictionary<string, string[]> Validate(PurchasingPreferenceRequest request)
    {
        var errors = new Dictionary<string, string[]>();
        if (!SupportedScreens.Contains(request.DefaultScreen))
            errors["defaultScreen"] = ["Choose a supported Purchasing screen."];
        if (request.DisplayDensity is not ("comfortable" or "compact"))
            errors["displayDensity"] = ["Choose comfortable or compact display density."];
        if (request.DefaultSearchText?.Length > 128)
            errors["defaultSearchText"] = ["Default search text may not exceed 128 characters."];
        if (!SupportedReportPeriods.Contains(request.DefaultReportPeriodDays))
            errors["defaultReportPeriodDays"] = ["Choose 30, 90, 180, or 365 days."];
        return errors;
    }

    private static PurchasingPreferenceResponse Defaults() => new(
        "P01", "comfortable", string.Empty, 90, false, false, false, null, 0);

    private static PurchasingPreferenceResponse ToResponse(PurchasingUserPreference preference) => new(
        preference.DefaultScreen,
        preference.DisplayDensity,
        preference.DefaultSearchText,
        preference.DefaultReportPeriodDays,
        preference.NotifyOnSupplierResponses,
        preference.NotifyOnDeliveryUpdates,
        preference.NotifyOnInvoiceUpdates,
        preference.UpdatedAtUtc,
        preference.Revision);
}

public sealed class PurchasingPreferenceValidationException(IDictionary<string, string[]> errors) : Exception
{
    public IDictionary<string, string[]> Errors { get; } = errors;
}
