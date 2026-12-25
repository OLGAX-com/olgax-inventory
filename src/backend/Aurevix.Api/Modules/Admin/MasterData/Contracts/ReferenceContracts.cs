using System.ComponentModel.DataAnnotations;

namespace Aurevix.Api.Modules.Admin.MasterData;

public sealed record ReferenceRequest(
    [Required] string Name,
    [Required] string Code,
    string? Description,
    [Required] string Status,
    string? MeasurementType,
    string? Conversion,
    int Version = 0
);

public sealed record StatusRequest([Required] string Status, int Version);

public sealed record ReferenceResponse(
    Guid Id,
    string Name,
    string Code,
    string Description,
    string Status,
    string? MeasurementType,
    string? Conversion,
    int Version
)
{
    public static ReferenceResponse From(ICatalogReference row)
    {
        // Only units have a measurement type and a conversion.
        var unit = row as Unit;
        return new(
            row.Id,
            row.Name,
            row.Code,
            row.Description,
            row.Status,
            unit?.MeasurementType,
            unit?.Conversion,
            row.Version
        );
    }
}
