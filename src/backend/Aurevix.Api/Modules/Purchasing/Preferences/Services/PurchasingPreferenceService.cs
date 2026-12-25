using Aurevix.Api.Data;
using Aurevix.Api.Modules.Purchasing.Preferences.Contracts;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Purchasing.Preferences;

/// <summary>Reads and saves the Purchasing settings of the signed-in user.</summary>
public sealed class PurchasingPreferenceService(ApplicationDbContext database, TimeProvider clock)
{
    public async Task<PurchasingPreferenceResponse> GetAsync(string userId, CancellationToken cancellationToken)
    {
        var preference = await database
            .PurchasingUserPreferences.AsNoTracking()
            .SingleOrDefaultAsync(item => item.UserId == userId, cancellationToken);
        return preference is null ? Defaults() : ToResponse(preference);
    }

    public async Task<PurchasingPreferenceResponse> SaveAsync(
        string userId,
        PurchasingPreferenceRequest request,
        CancellationToken cancellationToken
    )
    {
        var errors = Validate(request);
        if (errors.Count > 0)
            throw new PurchasingPreferenceValidationException(errors);

        var preference = await database.PurchasingUserPreferences.SingleOrDefaultAsync(
            item => item.UserId == userId,
            cancellationToken
        );
        if (preference is null)
        {
            // Revision 0 means "nothing saved yet". Any other number is a stale page, so the API answers 409.
            if (request.Revision != 0)
                throw new DbUpdateConcurrencyException("Preferences changed; reload before saving.");
            preference = new PurchasingUserPreference
            {
                Id = Guid.NewGuid(),
                UserId = userId,
                Revision = 1,
            };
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
        if (!PurchasingPreferenceOptions.Screens.Contains(request.DefaultScreen))
            errors["defaultScreen"] = ["Choose a supported Purchasing screen."];
        if (
            request.DisplayDensity
            is not (PurchasingPreferenceOptions.ComfortableDensity or PurchasingPreferenceOptions.CompactDensity)
        )
            errors["displayDensity"] = ["Choose comfortable or compact display density."];
        if (request.DefaultSearchText?.Length > PurchasingPreferenceOptions.MaximumSearchTextLength)
            errors["defaultSearchText"] =
            [
                $"Default search text may not exceed {PurchasingPreferenceOptions.MaximumSearchTextLength} characters.",
            ];
        if (!PurchasingPreferenceOptions.ReportPeriodDays.Contains(request.DefaultReportPeriodDays))
            errors["defaultReportPeriodDays"] = [ReportPeriodMessage()];
        return errors;
    }

    private static PurchasingPreferenceResponse Defaults() =>
        new(
            PurchasingPreferenceOptions.DefaultScreen,
            PurchasingPreferenceOptions.ComfortableDensity,
            string.Empty,
            PurchasingPreferenceOptions.DefaultReportPeriodDays,
            false,
            false,
            false,
            null,
            0
        );

    // Built from the options, so the message is still right after an option is added. Example: "30, 90, or 180".
    private static string ReportPeriodMessage()
    {
        var days = PurchasingPreferenceOptions.ReportPeriodDays;
        return $"Choose {string.Join(", ", days.SkipLast(1))}, or {days[^1]} days.";
    }

    private static PurchasingPreferenceResponse ToResponse(PurchasingUserPreference preference) =>
        new(
            preference.DefaultScreen,
            preference.DisplayDensity,
            preference.DefaultSearchText,
            preference.DefaultReportPeriodDays,
            preference.NotifyOnSupplierResponses,
            preference.NotifyOnDeliveryUpdates,
            preference.NotifyOnInvoiceUpdates,
            preference.UpdatedAtUtc,
            preference.Revision
        );
}

public sealed class PurchasingPreferenceValidationException(IDictionary<string, string[]> errors) : Exception
{
    public IDictionary<string, string[]> Errors { get; } = errors;
}
