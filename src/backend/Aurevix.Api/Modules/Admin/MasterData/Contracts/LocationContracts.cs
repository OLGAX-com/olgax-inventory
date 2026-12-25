using System.ComponentModel.DataAnnotations;

namespace Aurevix.Api.Modules.Admin.MasterData;

public sealed record LocationRequest(
    [Required] string Name,
    [Required] string Type,
    [Required] string Status,
    Guid? ParentId,
    string? Address,
    string? Code,
    string? Description,
    int Version = 0
);

public sealed record LocationResponse(
    Guid Id,
    string Code,
    string Name,
    string Type,
    string Status,
    Guid? ParentId,
    string Address,
    string Description,
    int Version
)
{
    public static LocationResponse From(Location x) =>
        new(x.Id, x.Code, x.Name, x.Type, x.Status, x.ParentLocationId, x.Address, x.Description, x.Version);
}
