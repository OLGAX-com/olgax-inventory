namespace Aurevix.Api.Modules.Purchasing.Preferences;

/// <summary>
/// Values that a Purchasing user can choose in Settings, and the values used before anything is saved.
/// The browser offers the same report periods from reportPeriods.ts.
/// </summary>
public static class PurchasingPreferenceOptions
{
    public const string DefaultScreen = "P01";
    public const string ComfortableDensity = "comfortable";
    public const string CompactDensity = "compact";
    public const int DefaultReportPeriodDays = 90;
    public const int MaximumSearchTextLength = 128;

    public static readonly IReadOnlyList<string> Screens = [DefaultScreen, "P03", "P06", "P08"];
    public static readonly IReadOnlyList<int> ReportPeriodDays = [30, DefaultReportPeriodDays, 180, 365];
}
