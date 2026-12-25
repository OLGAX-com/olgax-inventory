using System.Globalization;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Warehouse.Contracts;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse;

public sealed partial class WarehouseWorkspaceService(ApplicationDbContext db, IHostEnvironment environment)
{
    private const string DefaultWarehouseCode = WarehouseCodes.Central;
    private const int RecentLogCount = 50;

    private static readonly string[] AllowedStaffStorageStatuses =
    [
        "Stored",
        "Needs Relocation",
        "Awaiting Putaway",
        "Quarantined",
    ];

    public async Task<WarehouseOverviewDto> GetOverviewAsync(CancellationToken ct, string? activityOwner = null)
    {
        var zones = await db
            .WarehouseZones.AsNoTracking()
            .Where(z => z.WarehouseCode == DefaultWarehouseCode)
            .OrderBy(z => z.SortOrder)
            .ToListAsync(ct);

        var shelves = await db
            .WarehouseShelfLocations.AsNoTracking()
            .Where(s => s.WarehouseCode == DefaultWarehouseCode)
            .OrderBy(s => s.LocationCode)
            .ToListAsync(ct);

        var items = await db
            .WarehouseStockItems.AsNoTracking()
            .Where(i => i.WarehouseCode == DefaultWarehouseCode)
            .OrderBy(i => i.Sku)
            .ToListAsync(ct);

        var zoneById = zones.ToDictionary(z => z.Id);
        var zoneDtos = zones.Select(z => ToZoneDto(z, shelves.Where(s => s.ZoneId == z.Id).ToList())).ToList();
        var shelfDtos = shelves
            .Select(s => ToShelfDto(s, zoneById[s.ZoneId], items.Where(i => IsStoredOn(i, s)).ToList()))
            .ToList();
        var itemDtos = items.Select(i => ToStockDto(i, zoneById[i.ZoneId])).ToList();
        var summary = new WarehouseSummaryDto(
            TotalSkus: itemDtos.Count,
            InStockCount: itemDtos.Count(i => i.ManagerStatus == "In Stock"),
            LowStockCount: itemDtos.Count(i => i.ManagerStatus == "Low Stock"),
            OutOfStockCount: itemDtos.Count(i => i.ManagerStatus == "Out of Stock"),
            TotalUnits: itemDtos.Sum(i => i.StockQty),
            TotalShelves: shelfDtos.Count,
            OccupiedShelves: shelfDtos.Count(s => s.Status == WarehouseShelfRules.Occupied),
            AvailableShelves: shelfDtos.Count(s => s.Status == WarehouseShelfRules.Available),
            ActiveZones: zoneDtos.Count
        );
        return new WarehouseOverviewDto(
            summary,
            zoneDtos,
            shelfDtos,
            itemDtos,
            await LoadRecentLogsAsync(activityOwner, ct)
        );
    }

    private async Task<List<WarehouseAuditLogDto>> LoadRecentLogsAsync(string? owner, CancellationToken ct)
    {
        // Sorted in memory, because SQLite in the tests cannot sort by DateTimeOffset.
        var logs = await db
            .WarehouseAuditLogs.AsNoTracking()
            .Where(l => l.WarehouseCode == DefaultWarehouseCode && (owner == null || l.Actor == owner))
            .ToListAsync(ct);
        return logs.OrderByDescending(l => l.CreatedAtUtc)
            .Take(RecentLogCount)
            .Select(l => new WarehouseAuditLogDto(
                l.Id,
                l.Type,
                l.Reference,
                l.Detail,
                l.Actor,
                l.Location,
                l.CreatedAtUtc
            ))
            .ToList();
    }

    /// <summary>Older stock has no shelf id. It belongs to the shelf with the same zone and bin name.</summary>
    private static bool IsStoredOn(WarehouseStockItem item, WarehouseShelfLocation shelf) =>
        item.ShelfLocationId == shelf.Id
        || (
            item.ZoneId == shelf.ZoneId
            && string.Equals(item.Bin, shelf.Bin, StringComparison.OrdinalIgnoreCase)
            && !string.IsNullOrWhiteSpace(shelf.Bin)
        );

    private static WarehouseZoneDto ToZoneDto(WarehouseZone zone, List<WarehouseShelfLocation> shelves) =>
        new(
            zone.Id,
            zone.Code,
            zone.Name,
            zone.Category,
            zone.Emoji,
            zone.TotalCapacity,
            zone.OccupiedPallets,
            zone.TotalCapacity > 0 ? (int)Math.Round(zone.OccupiedPallets * 100.0 / zone.TotalCapacity) : 0,
            zone.Temperature,
            zone.Aisles,
            zone.AssignedStaff,
            zone.Status,
            zone.Description,
            shelves.Count,
            shelves.Count(s => s.Status == WarehouseShelfRules.Occupied),
            shelves.Count(s => s.Status == WarehouseShelfRules.Available),
            zone.Version
        );

    public async Task<IReadOnlyList<WarehouseZoneDto>> GetZonesAsync(CancellationToken ct) =>
        (await GetOverviewAsync(ct)).Zones;

    public async Task<IReadOnlyList<WarehouseShelfLocationDto>> GetShelfLocationsAsync(
        string? zoneCode,
        string? status,
        string? search,
        CancellationToken ct
    )
    {
        var overview = await GetOverviewAsync(ct);
        IEnumerable<WarehouseShelfLocationDto> query = overview.ShelfLocations;

        if (!string.IsNullOrWhiteSpace(zoneCode) && !string.Equals(zoneCode, "All", StringComparison.OrdinalIgnoreCase))
        {
            var normZone = NormalizeZoneLookup(zoneCode);
            query = query.Where(s =>
                NormalizeZoneLookup(s.ZoneCode) == normZone
                || s.ZoneName.Contains(zoneCode.Trim(), StringComparison.OrdinalIgnoreCase)
            );
        }

        if (!string.IsNullOrWhiteSpace(status) && !string.Equals(status, "All", StringComparison.OrdinalIgnoreCase))
        {
            query = query.Where(s => string.Equals(s.Status, status.Trim(), StringComparison.OrdinalIgnoreCase));
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(s =>
                s.LocationCode.Contains(term, StringComparison.OrdinalIgnoreCase)
                || s.AssignedProductSummary.Contains(term, StringComparison.OrdinalIgnoreCase)
                || s.AssignedSkuSummary.Contains(term, StringComparison.OrdinalIgnoreCase)
                || s.AssignedStaff.Contains(term, StringComparison.OrdinalIgnoreCase)
            );
        }

        return query.ToList();
    }

    public async Task<WarehouseShelfLocationDto> CreateShelfLocationAsync(
        CreateShelfLocationRequest request,
        string actorUsername,
        CancellationToken ct
    )
    {
        var locationCode = request.LocationCode.Trim().ToUpperInvariant();
        var zone = await FindZoneAsync(request.ZoneCode, ct);

        if (
            await db.WarehouseShelfLocations.AnyAsync(
                s => s.WarehouseCode == DefaultWarehouseCode && s.NormalizedLocationCode == locationCode,
                ct
            )
        )
        {
            throw new WarehouseConflictException($"Shelf location '{locationCode}' already exists.");
        }

        var rack = request.Rack.Trim();
        var shelf = request.Shelf.Trim();
        var bin = string.IsNullOrWhiteSpace(request.Bin)
            ? $"Bin {zone.Code.Replace("ZONE-", "")}{shelf}"
            : request.Bin.Trim();

        if (bin.Length > WarehouseLimits.BinLength)
            throw new WarehouseValidationException(
                nameof(request.Bin),
                $"Enter a bin name of up to {WarehouseLimits.BinLength} characters."
            );

        var entity = new WarehouseShelfLocation
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            LocationCode = locationCode,
            NormalizedLocationCode = locationCode,
            ZoneId = zone.Id,
            Rack = rack,
            Shelf = shelf,
            Bin = bin,
            Status = WarehouseShelfRules.Available,
            AssignedStaff = request.AssignedStaff.Trim(),
            Version = 1,
        };

        db.WarehouseShelfLocations.Add(entity);
        AddAudit(
            "Location",
            entity.LocationCode,
            $"Created shelf location {entity.LocationCode} in {zone.Name} assigned to {entity.AssignedStaff}.",
            actorUsername,
            $"{zone.Code} · Rack {rack}"
        );

        await db.SaveChangesAsync(ct);

        return ToShelfDto(entity, zone, []);
    }

    public async Task<WarehouseShelfLocationDto> UpdateShelfLocationAsync(
        Guid id,
        UpdateShelfLocationRequest request,
        string actorUsername,
        CancellationToken ct
    )
    {
        var entity = await db
            .WarehouseShelfLocations.Include(s => s.Zone)
            .Include(s => s.StockItems)
            .SingleOrDefaultAsync(s => s.Id == id && s.WarehouseCode == DefaultWarehouseCode, ct);
        if (entity is null)
            throw new WarehouseNotFoundException($"Shelf location '{id}' was not found.");

        if (!WarehouseShelfRules.Statuses.Contains(request.Status.Trim()))
            throw new WarehouseValidationException(nameof(request.Status), "Invalid shelf occupancy status.");

        if (entity.Version != request.Version)
            throw new WarehouseConflictException(
                "This shelf location changed in another request. Reload and try again."
            );

        entity.Status = request.Status.Trim();
        entity.AssignedStaff = request.AssignedStaff.Trim();
        entity.Version++;

        AddAudit(
            "Location",
            entity.LocationCode,
            $"Updated shelf {entity.LocationCode} status to {entity.Status} (staff: {entity.AssignedStaff}).",
            actorUsername,
            entity.Zone.Name
        );

        await db.SaveChangesAsync(ct);

        return ToShelfDto(entity, entity.Zone, entity.StockItems.ToList());
    }

    public async Task<IReadOnlyList<WarehouseStockItemDto>> GetInventoryAsync(CancellationToken ct) =>
        (await GetOverviewAsync(ct)).Inventory;

    private async Task<WarehouseZone> FindZoneAsync(string zoneCode, CancellationToken ct)
    {
        var code = NormalizeZoneLookup(zoneCode);
        return await db.WarehouseZones.SingleOrDefaultAsync(
            z => z.WarehouseCode == DefaultWarehouseCode && z.NormalizedCode == code,
            ct
        ) ?? throw UnknownZone(zoneCode);
    }

    private static WarehouseValidationException UnknownZone(string zoneCode) =>
        new("ZoneCode", $"Storage zone '{zoneCode}' does not exist.");

    private static WarehouseShelfLocationDto ToShelfDto(
        WarehouseShelfLocation shelf,
        WarehouseZone zone,
        IReadOnlyCollection<WarehouseStockItem> stock
    ) =>
        new(
            shelf.Id,
            shelf.LocationCode,
            zone.Id,
            zone.Code,
            zone.Name,
            zone.Category,
            shelf.Rack,
            shelf.Shelf,
            shelf.Bin,
            shelf.Status,
            shelf.AssignedStaff,
            stock.Count > 0
                ? string.Join(", ", stock.Select(i => $"{i.Name} · {i.StockQty} units"))
                : "No stock assigned",
            stock.Count > 0 ? string.Join(", ", stock.Select(i => i.Sku)) : "0 stock · usable shelf",
            shelf.Version
        );

    private void AddAudit(string type, string reference, string detail, string actor, string location) =>
        db.WarehouseAuditLogs.Add(
            new WarehouseAuditLog
            {
                Id = Guid.NewGuid(),
                WarehouseCode = DefaultWarehouseCode,
                Type = type,
                Reference = reference,
                Detail = detail,
                Actor = actor,
                Location = location,
                CreatedAtUtc = DateTimeOffset.UtcNow,
            }
        );

    private static string NormalizeZoneLookup(string raw)
    {
        var trimmed = raw.Trim().ToUpperInvariant();
        if (trimmed.StartsWith("ZONE ", StringComparison.Ordinal))
        {
            var letter = trimmed.Substring(5).Split(' ')[0].Trim();
            return $"ZONE-{letter}";
        }
        return trimmed;
    }

    internal static string ComputeManagerStatus(WarehouseStockItem item)
    {
        if (item.IsQuarantined)
            return "Quarantined";
        if (item.StockQty <= 0)
            return "Out of Stock";
        if (item.StockQty <= item.ReorderLevel)
            return "Low Stock";
        return "In Stock";
    }

    private static WarehouseStockItemDto ToStockDto(WarehouseStockItem item, WarehouseZone zone) =>
        new(
            item.Id,
            item.Sku,
            item.Barcode,
            item.Name,
            item.Category,
            item.Supplier,
            item.ZoneId,
            zone.Code,
            zone.Name,
            zone.Emoji,
            item.ShelfLocationId,
            item.Rack,
            item.Bin,
            item.StockQty,
            item.ReorderLevel,
            item.BatchNumber,
            item.ExpiryDate?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) ?? "N/A",
            item.UnitPriceLkr,
            $"LKR {item.UnitPriceLkr.ToString("N0", CultureInfo.InvariantCulture)}",
            ComputeManagerStatus(item),
            item.StaffStorageStatus,
            item.UpdatedAtUtc,
            item.Version
        );
}
