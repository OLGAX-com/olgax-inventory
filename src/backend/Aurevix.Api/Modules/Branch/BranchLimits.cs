namespace Aurevix.Api.Modules.Branch;

public static class BranchLimits
{
    public const int CountReasonLength = 500;
    public const int NoteLength = 1000;
    public const int WarehouseRequestLines = 100;

    public const int PhotoBytes = 5 * 1024 * 1024;

    /// <summary>Base64 text is about one third longer than the photo it contains.</summary>
    public const int PhotoTextLength = 7_000_000;
}
