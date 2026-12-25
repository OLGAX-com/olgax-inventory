using System.Text.RegularExpressions;

namespace Aurevix.Api.Modules.Admin.MasterData;

/// <summary>Field rules for a category, brand or unit.</summary>
public static class ReferenceValidator
{
    public static string? FindError(ReferenceRequest request, bool isUnit) =>
        string.IsNullOrWhiteSpace(request.Name)
        || request.Name.Trim().Length > MasterDataLimits.NameLength
        || !Regex.IsMatch(request.Code ?? "", MasterDataLimits.ReferenceCodePattern)
        || request.Description?.Length > MasterDataLimits.ReferenceDescriptionLength
        || request.Status is not (MasterDataStatus.Active or MasterDataStatus.Inactive)
        || isUnit && !HasValidUnitFields(request)
            ? "Check the reference name, code, status and supported fields."
            : null;

    private static bool HasValidUnitFields(ReferenceRequest request) =>
        request.MeasurementType is "Count" or "Weight" or "Volume" or "Packaging"
        && !(request.Conversion?.Length > MasterDataLimits.UnitConversionLength)
        && !MasterDataText.HasLineBreak(request.Conversion);
}
