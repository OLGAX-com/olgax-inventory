namespace Aurevix.Api.Modules.Warehouse;

/// <summary>
/// The largest texts and quantities the warehouse accepts. A text limit must not be larger than its
/// database column, because PostgreSQL refuses longer text. WarehouseInputLimitTests checks this.
/// </summary>
public static class WarehouseLimits
{
    public const int MaximumQuantity = 1_000_000;

    public const int BinLength = 32;
    public const int TaskDetailLength = 400;
    public const int InstructionDetailLength = 400;
    public const int InstructionActionLength = 64;
    public const int RelocationTitleLength = 200;

    /// <summary>All notes of one exception together, because they are saved in one column.</summary>
    public const int ExceptionNotesLength = 1000;
    public const int ExceptionActionLength = 300;

    public const int RequestRemarksLength = 500;
    public const int ReceiptSummaryLength = 300;

    public const int ChatMessageLength = 2000;
    public const int ChatSnippetLength = 500;

    public const int AuditReferenceLength = 64;
    public const int AuditDetailLength = 500;
    public const int NotificationDetailLength = 500;
}
