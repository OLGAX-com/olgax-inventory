namespace Aurevix.Api.Modules.Admin.MasterData;

public static class LocationTypes
{
    public const string Branch = "Branch";
    public const string Warehouse = "Warehouse";
    public const string Storage = "Storage";

    public static bool IsKnown(string? type) => type is Branch or Warehouse or Storage;

    public static string CodePrefix(string type) =>
        type switch
        {
            Branch => "BR",
            Warehouse => "WH",
            _ => "ST",
        };
}

public static class MasterDataStatus
{
    public const string Planned = "Planned";
    public const string Active = "Active";
    public const string Inactive = "Inactive";
}
