using System.Text.RegularExpressions;
using Aurevix.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Admin.MasterData;

/// <summary>Rules for saving a branch, warehouse or storage location. Each method returns the first problem.</summary>
public sealed class LocationValidator(ApplicationDbContext database)
{
    public async Task<string?> FindErrorAsync(LocationRequest request, Guid? id, CancellationToken ct) =>
        FindFieldError(request, isUpdate: id is not null)
        ?? await FindNameErrorAsync(request, id, ct)
        ?? await FindParentErrorAsync(request, id, ct)
        ?? await FindChildrenErrorAsync(request, id, ct);

    public static string? FindFieldError(LocationRequest request, bool isUpdate)
    {
        if (string.IsNullOrWhiteSpace(request.Name) || request.Name.Trim().Length > MasterDataLimits.NameLength)
            return $"Enter a location name of up to {MasterDataLimits.NameLength} characters.";
        if (
            !LocationTypes.IsKnown(request.Type)
            || request.Status is not (MasterDataStatus.Planned or MasterDataStatus.Active)
        )
            return "Choose a supported location type and status.";
        if (
            request.Address?.Length > MasterDataLimits.LocationAddressLength
            || request.Description?.Length > MasterDataLimits.LocationDescriptionLength
            || !string.IsNullOrEmpty(request.Code) && !Regex.IsMatch(request.Code, MasterDataLimits.LocationCodePattern)
        )
            return "A location field exceeds its supported format.";
        if (isUpdate && string.IsNullOrWhiteSpace(request.Code))
            return "A location code is required when updating a location.";
        return request.Type == LocationTypes.Storage && request.ParentId is null
            ? "Storage requires a parent branch."
            : null;
    }

    private async Task<string?> FindNameErrorAsync(LocationRequest request, Guid? id, CancellationToken ct)
    {
        var name = MasterDataText.Normalize(request.Name);
        return await database.Locations.AnyAsync(x => x.Id != id && x.NormalizedName == name, ct)
            ? "This location name is already in use."
            : null;
    }

    private async Task<string?> FindParentErrorAsync(LocationRequest request, Guid? id, CancellationToken ct)
    {
        if (request.ParentId is not { } parentId)
            return null;

        var parent = await database.Locations.SingleOrDefaultAsync(x => x.Id == parentId, ct);
        if (parent is null || parentId == id || !CanBeParent(parent, request))
            return "Choose an eligible parent location.";

        // Walk up to the top location. Meeting this location again would mean it is its own parent.
        var current = parent;
        var visited = new HashSet<Guid>();
        while (current.ParentLocationId is { } nextId)
        {
            if (!visited.Add(current.Id) || nextId == id)
                return "Location parent relationships cannot contain a cycle.";
            var next = await database.Locations.SingleOrDefaultAsync(x => x.Id == nextId, ct);
            if (next is null)
                return "The parent location tree is invalid.";
            current = next;
        }
        return null;
    }

    public static bool CanBeParent(Location parent, LocationRequest child) =>
        parent.Type != LocationTypes.Storage
        && (child.Type != LocationTypes.Storage || parent.Type == LocationTypes.Branch)
        && (child.Status != MasterDataStatus.Active || parent.Status == MasterDataStatus.Active);

    private async Task<string?> FindChildrenErrorAsync(LocationRequest request, Guid? id, CancellationToken ct)
    {
        if (id is null)
            return null;

        var children = await database.Locations.Where(x => x.ParentLocationId == id).ToListAsync(ct);
        if (children.Count == 0)
            return null;
        if (
            request.Type == LocationTypes.Storage
            || request.Type != LocationTypes.Branch && children.Any(x => x.Type == LocationTypes.Storage)
        )
            return "Reassign child locations before changing this parent type.";
        return request.Status == MasterDataStatus.Planned && children.Any(x => x.Status == MasterDataStatus.Active)
            ? "Active child locations require an active parent."
            : null;
    }
}
