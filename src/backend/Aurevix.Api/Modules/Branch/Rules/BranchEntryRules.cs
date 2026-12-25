namespace Aurevix.Api.Modules.Branch;

/// <summary>
/// The kinds of branch records and the decisions each kind allows. A record starts as Pending and
/// gets one decision. Only a task has two steps: Acknowledged and then Completed.
/// </summary>
public static class BranchEntryRules
{
    public const string Request = "Request";
    public const string Damage = "Damage";
    public const string Expiry = "Expiry";
    public const string NearExpiry = "Near expiry";
    public const string Task = "Task";
    public const string Message = "Message";
    public const string Scan = "Scan";

    // The API writes these kinds itself. A user cannot create them through the general entry form.
    public const string Count = "Count";
    public const string WarehouseRequest = "Warehouse request";
    public const string ReportExport = "Report export";

    public const string Pending = "Pending";
    public const string Recorded = "Recorded";
    public const string Removed = "Removed";

    public static readonly IReadOnlyList<string> UserKinds = [Request, Damage, Expiry, NearExpiry, Task, Message, Scan];
    public static readonly IReadOnlyList<string> Priorities = ["Low", "Medium", "High"];
    public static readonly IReadOnlyList<string> Reports = ["Inventory", "Low stock", "Movement", "Exceptions"];
    public static readonly IReadOnlyList<string> ExportFormats = ["CSV", "Print"];
    public static readonly IReadOnlyList<string> Themes = ["light", "dark"];

    /// <summary>Tasks and messages go to another member. All other kinds are about a product.</summary>
    public static bool IsForMember(string kind) => kind is Task or Message;

    public static string FirstStatus(string kind) =>
        kind switch
        {
            Message => "Sent",
            Scan => Recorded,
            _ => Pending,
        };

    public static bool IsDecisionAllowed(string kind, string decision) =>
        kind switch
        {
            Task => decision is "Acknowledged" or "Completed",
            Request => decision is "Approved" or "Rejected",
            Damage or Expiry => decision is "Resolved" or Removed,
            NearExpiry => decision == "Resolved",
            _ => false,
        };

    public static bool CanStillDecide(string kind, string currentStatus, string decision) =>
        currentStatus == Pending || (kind == Task && currentStatus == "Acknowledged" && decision == "Completed");
}
