namespace Aurevix.Api.Modules.Warehouse.Domain;

/// <summary>
/// Centralized configuration constants and notification styling tokens for Central Warehouse workflows.
/// Eliminates magic literals across service and schema layers.
/// </summary>
internal static class WarehouseDefaults
{
    public const string DefaultWarehouseCode = "WH_001";
    public const string OpenPoolAssignee = "@pool";
    public const string FacilityName = "Central Warehouse";
    public const string PurchasingManagerName = "Sakith Wijesinghe";
    public const double SriLankaUtcOffsetHours = 5.5;

    public const int MaxAuditDetailLength = 500;
    public const int MaxNoteLength = 500;
    public const int MaxTargetPageLength = 32;
    public const int MaxActionRequiredLength = 300;
    public const int MaxMeasureLabelLength = 80;

    public const string ToneBlue = "blue";
    public const string ToneGreen = "green";
    public const string ToneAmber = "amber";
    public const string ToneRed = "red";

    public const string AccentInfo = "#2563eb";
    public const string AccentSuccess = "#16a34a";
    public const string AccentWarning = "#d97706";
    public const string AccentDanger = "#dc2626";
}
