using System.Globalization;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Warehouse.Contracts;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse;

public sealed class WarehouseValidationException(string field, string message)
    : Exception(message)
{
    public string Field { get; } = field;
}

public sealed class WarehouseConflictException(string message) : Exception(message);
public sealed class WarehouseNotFoundException(string message) : Exception(message);

public sealed class WarehouseWorkspaceService(
    ApplicationDbContext db,
    IHostEnvironment environment)
{
    private const string DefaultWarehouseCode = "WH_001";

    private static readonly string[] AllowedShelfStatuses =
    [
        "Occupied",
        "Available",
        "Unavailable / Maintenance"
    ];

    private static readonly string[] AllowedStaffStorageStatuses =
    [
        "Stored",
        "Needs Relocation",
        "Awaiting Putaway",
        "Quarantined"
    ];

    public async Task<WarehouseOverviewDto> GetOverviewAsync(CancellationToken ct, string? activityOwner = null)
    {
        var zones = await db.WarehouseZones
            .AsNoTracking()
            .Where(z => z.WarehouseCode == DefaultWarehouseCode)
            .OrderBy(z => z.SortOrder)
            .ToListAsync(ct);

        var shelves = await db.WarehouseShelfLocations
            .AsNoTracking()
            .Where(s => s.WarehouseCode == DefaultWarehouseCode)
            .OrderBy(s => s.LocationCode)
            .ToListAsync(ct);

        var items = await db.WarehouseStockItems
            .AsNoTracking()
            .Where(i => i.WarehouseCode == DefaultWarehouseCode)
            .OrderBy(i => i.Sku)
            .ToListAsync(ct);

        var logs = (await db.WarehouseAuditLogs
            .AsNoTracking()
            .Where(l => l.WarehouseCode == DefaultWarehouseCode && (activityOwner == null || l.Actor == activityOwner))
            .ToListAsync(ct))
            .OrderByDescending(l => l.CreatedAtUtc)
            .Take(50)
            .ToList();

        var zoneMap = zones.ToDictionary(z => z.Id);
        var zoneDtos = zones.Select(z =>
        {
            var zoneShelves = shelves.Where(s => s.ZoneId == z.Id).ToList();
            var occupiedShelves = zoneShelves.Count(s => s.Status == "Occupied");
            var availableShelves = zoneShelves.Count(s => s.Status == "Available");
            var capPct = z.TotalCapacity > 0
                ? (int)Math.Round(z.OccupiedPallets * 100.0 / z.TotalCapacity)
                : 0;
            return new WarehouseZoneDto(
                z.Id,
                z.Code,
                z.Name,
                z.Category,
                z.Emoji,
                z.TotalCapacity,
                z.OccupiedPallets,
                capPct,
                z.Temperature,
                z.Aisles,
                z.AssignedStaff,
                z.Status,
                z.Description,
                zoneShelves.Count,
                occupiedShelves,
                availableShelves,
                z.Version);
        }).ToList();

        var shelfDtos = shelves.Select(s =>
        {
            var z = zoneMap[s.ZoneId];
            var assignedItems = items.Where(i =>
                i.ShelfLocationId == s.Id ||
                (i.ZoneId == s.ZoneId &&
                 string.Equals(i.Bin, s.Bin, StringComparison.OrdinalIgnoreCase) &&
                 !string.IsNullOrWhiteSpace(s.Bin))).ToList();

            var productSummary = assignedItems.Count > 0
                ? string.Join(", ", assignedItems.Select(i => $"{i.Name} · {i.StockQty} units"))
                : "No stock assigned";
            var skuSummary = assignedItems.Count > 0
                ? string.Join(", ", assignedItems.Select(i => i.Sku))
                : "0 stock · usable shelf";

            return new WarehouseShelfLocationDto(
                s.Id,
                s.LocationCode,
                s.ZoneId,
                z.Code,
                z.Name,
                z.Category,
                s.Rack,
                s.Shelf,
                s.Bin,
                s.Status,
                s.AssignedStaff,
                productSummary,
                skuSummary,
                s.Version);
        }).ToList();

        var itemDtos = items.Select(i => ToStockDto(i, zoneMap[i.ZoneId])).ToList();
        var logDtos = logs.Select(l => new WarehouseAuditLogDto(
            l.Id, l.Type, l.Reference, l.Detail, l.Actor, l.Location, l.CreatedAtUtc)).ToList();

        var inStockCount = itemDtos.Count(i => i.ManagerStatus == "In Stock");
        var lowStockCount = itemDtos.Count(i => i.ManagerStatus == "Low Stock");
        var outOfStockCount = itemDtos.Count(i => i.ManagerStatus == "Out of Stock");
        var occupiedShelvesTotal = shelfDtos.Count(s => s.Status == "Occupied");
        var availableShelvesTotal = shelfDtos.Count(s => s.Status == "Available");

        var summary = new WarehouseSummaryDto(
            TotalSkus: itemDtos.Count,
            InStockCount: inStockCount,
            LowStockCount: lowStockCount,
            OutOfStockCount: outOfStockCount,
            TotalUnits: itemDtos.Sum(i => i.StockQty),
            TotalShelves: shelfDtos.Count,
            OccupiedShelves: occupiedShelvesTotal,
            AvailableShelves: availableShelvesTotal,
            ActiveZones: zoneDtos.Count);

        return new WarehouseOverviewDto(summary, zoneDtos, shelfDtos, itemDtos, logDtos);
    }

    public async Task<IReadOnlyList<WarehouseZoneDto>> GetZonesAsync(CancellationToken ct)
        => (await GetOverviewAsync(ct)).Zones;

    public async Task<IReadOnlyList<WarehouseShelfLocationDto>> GetShelfLocationsAsync(
        string? zoneCode, string? status, string? search, CancellationToken ct)
    {
        var overview = await GetOverviewAsync(ct);
        IEnumerable<WarehouseShelfLocationDto> query = overview.ShelfLocations;

        if (!string.IsNullOrWhiteSpace(zoneCode) && !string.Equals(zoneCode, "All", StringComparison.OrdinalIgnoreCase))
        {
            var normZone = NormalizeZoneLookup(zoneCode);
            query = query.Where(s =>
                NormalizeZoneLookup(s.ZoneCode) == normZone ||
                s.ZoneName.Contains(zoneCode.Trim(), StringComparison.OrdinalIgnoreCase));
        }

        if (!string.IsNullOrWhiteSpace(status) && !string.Equals(status, "All", StringComparison.OrdinalIgnoreCase))
        {
            query = query.Where(s => string.Equals(s.Status, status.Trim(), StringComparison.OrdinalIgnoreCase));
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(s =>
                s.LocationCode.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                s.AssignedProductSummary.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                s.AssignedSkuSummary.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                s.AssignedStaff.Contains(term, StringComparison.OrdinalIgnoreCase));
        }

        return query.ToList();
    }

    public async Task<WarehouseShelfLocationDto> CreateShelfLocationAsync(
        CreateShelfLocationRequest request, string actorUsername, CancellationToken ct)
    {
        var locationCode = request.LocationCode.Trim().ToUpperInvariant();
        var normalizedLocationCode = locationCode;
        var normZoneCode = NormalizeZoneLookup(request.ZoneCode);

        var zone = await db.WarehouseZones
            .SingleOrDefaultAsync(z => z.WarehouseCode == DefaultWarehouseCode && z.NormalizedCode == normZoneCode, ct);
        if (zone is null)
            throw new WarehouseValidationException(nameof(request.ZoneCode), $"Storage zone '{request.ZoneCode}' does not exist.");

        if (await db.WarehouseShelfLocations.AnyAsync(
                s => s.WarehouseCode == DefaultWarehouseCode && s.NormalizedLocationCode == normalizedLocationCode, ct))
        {
            throw new WarehouseConflictException($"Shelf location '{locationCode}' already exists.");
        }

        var rack = request.Rack.Trim();
        var shelf = request.Shelf.Trim();
        var bin = string.IsNullOrWhiteSpace(request.Bin)
            ? $"Bin {zone.Code.Replace("ZONE-", "")}{shelf}"
            : request.Bin.Trim();

        var entity = new WarehouseShelfLocation
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            LocationCode = locationCode,
            NormalizedLocationCode = normalizedLocationCode,
            ZoneId = zone.Id,
            Rack = rack,
            Shelf = shelf,
            Bin = bin,
            Status = "Available",
            AssignedStaff = request.AssignedStaff.Trim(),
            Version = 1,
        };

        db.WarehouseShelfLocations.Add(entity);
        db.WarehouseAuditLogs.Add(new WarehouseAuditLog
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            Type = "Location",
            Reference = entity.LocationCode,
            Detail = $"Created shelf location {entity.LocationCode} in {zone.Name} assigned to {entity.AssignedStaff}.",
            Actor = actorUsername,
            Location = $"{zone.Code} · Rack {rack}",
            CreatedAtUtc = DateTimeOffset.UtcNow,
        });

        await db.SaveChangesAsync(ct);

        return new WarehouseShelfLocationDto(
            entity.Id,
            entity.LocationCode,
            zone.Id,
            zone.Code,
            zone.Name,
            zone.Category,
            entity.Rack,
            entity.Shelf,
            entity.Bin,
            entity.Status,
            entity.AssignedStaff,
            "No stock assigned",
            "0 stock · usable shelf",
            entity.Version);
    }

    public async Task<WarehouseShelfLocationDto> UpdateShelfLocationAsync(
        Guid id, UpdateShelfLocationRequest request, string actorUsername, CancellationToken ct)
    {
        var entity = await db.WarehouseShelfLocations
            .Include(s => s.Zone)
            .Include(s => s.StockItems)
            .SingleOrDefaultAsync(s => s.Id == id && s.WarehouseCode == DefaultWarehouseCode, ct);
        if (entity is null)
            throw new WarehouseNotFoundException($"Shelf location '{id}' was not found.");

        if (!AllowedShelfStatuses.Contains(request.Status.Trim()))
            throw new WarehouseValidationException(nameof(request.Status), "Invalid shelf occupancy status.");

        if (entity.Version != request.Version)
            throw new WarehouseConflictException("This shelf location changed in another request. Reload and try again.");

        entity.Status = request.Status.Trim();
        entity.AssignedStaff = request.AssignedStaff.Trim();
        entity.Version++;

        db.WarehouseAuditLogs.Add(new WarehouseAuditLog
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            Type = "Location",
            Reference = entity.LocationCode,
            Detail = $"Updated shelf {entity.LocationCode} status to {entity.Status} (staff: {entity.AssignedStaff}).",
            Actor = actorUsername,
            Location = entity.Zone.Name,
            CreatedAtUtc = DateTimeOffset.UtcNow,
        });

        await db.SaveChangesAsync(ct);

        var assignedItems = entity.StockItems.ToList();
        return new WarehouseShelfLocationDto(
            entity.Id,
            entity.LocationCode,
            entity.ZoneId,
            entity.Zone.Code,
            entity.Zone.Name,
            entity.Zone.Category,
            entity.Rack,
            entity.Shelf,
            entity.Bin,
            entity.Status,
            entity.AssignedStaff,
            assignedItems.Count > 0
                ? string.Join(", ", assignedItems.Select(i => $"{i.Name} · {i.StockQty} units"))
                : "No stock assigned",
            assignedItems.Count > 0
                ? string.Join(", ", assignedItems.Select(i => i.Sku))
                : "0 stock · usable shelf",
            entity.Version);
    }

    public async Task<IReadOnlyList<WarehouseStockItemDto>> GetInventoryAsync(CancellationToken ct)
        => (await GetOverviewAsync(ct)).Inventory;

    public async Task<WarehouseStockItemDto> UpdateStockAsync(
        string sku, UpdateWarehouseStockRequest request, string actorUsername, CancellationToken ct, bool staffOperation = false)
    {
        var normalizedSku = sku.Trim().ToUpperInvariant();
        var item = await db.WarehouseStockItems
            .Include(i => i.Zone)
            .Include(i => i.ShelfLocation)
            .SingleOrDefaultAsync(i => i.WarehouseCode == DefaultWarehouseCode && i.NormalizedSku == normalizedSku, ct);

        if (item is null)
            throw new WarehouseNotFoundException($"Warehouse SKU '{sku}' was not found.");

        if (request.Version.HasValue && item.Version != request.Version.Value)
            throw new WarehouseConflictException($"Stock record for '{sku}' changed in another session. Reload and retry.");

        if (staffOperation && (request.IsQuarantined.HasValue || item.IsQuarantined || item.StaffStorageStatus == "Quarantined" ||
            request.StaffStorageStatus is not (null or "Stored")))
            throw new WarehouseValidationException("stock", "Handling quarantined stock requires manager review.");
        if (staffOperation && string.IsNullOrWhiteSpace(request.Bin) &&
            (!string.IsNullOrWhiteSpace(request.ZoneCode) || !string.IsNullOrWhiteSpace(request.Rack)))
            throw new WarehouseValidationException("bin", "Select a recorded shelf to relocate stock.");
        var previousShelf = item.ShelfLocation;
        var previousQty = item.StockQty;
        var previousBin = item.Bin;

        if (!string.IsNullOrWhiteSpace(request.ZoneCode))
        {
            var normZone = NormalizeZoneLookup(request.ZoneCode);
            var targetZone = await db.WarehouseZones
                .SingleOrDefaultAsync(z => z.WarehouseCode == DefaultWarehouseCode && z.NormalizedCode == normZone, ct);
            if (targetZone is null)
                throw new WarehouseValidationException(nameof(request.ZoneCode), $"Storage zone '{request.ZoneCode}' does not exist.");
            item.ZoneId = targetZone.Id;
            item.Zone = targetZone;
        }

        if (!string.IsNullOrWhiteSpace(request.Rack))
            item.Rack = request.Rack.Trim();

        if (!string.IsNullOrWhiteSpace(request.Bin))
        {
            var nextBin = request.Bin.Trim();
            item.Bin = nextBin;
            var matchingShelves = await db.WarehouseShelfLocations
                .Where(s => s.WarehouseCode == DefaultWarehouseCode && s.ZoneId == item.ZoneId &&
                    (s.Bin == nextBin || s.LocationCode == nextBin.ToUpperInvariant()))
                .Take(2).ToListAsync(ct);
            if (matchingShelves.Count > 1 || (staffOperation && matchingShelves.Count == 0))
                throw new WarehouseValidationException("bin", "Choose an unambiguous shelf in the selected zone.");
            var matchingShelf = matchingShelves.SingleOrDefault();
            if (matchingShelf is not null)
            {
                if (staffOperation && matchingShelf.Status == "Unavailable / Maintenance")
                    throw new WarehouseValidationException("bin", "This location is unavailable.");
                if (previousShelf != null && previousShelf.Id != matchingShelf.Id &&
                    !await db.WarehouseStockItems.AnyAsync(i => i.Id != item.Id &&
                        i.ShelfLocationId == previousShelf.Id && i.StockQty > 0, ct))
                {
                    previousShelf.Status = "Available";
                    previousShelf.Version++;
                }
                item.Rack = matchingShelf.Rack;
                item.Bin = matchingShelf.Bin;
                item.ShelfLocationId = matchingShelf.Id;
                item.ShelfLocation = matchingShelf;
                matchingShelf.Status = request.StockQty > 0 || await db.WarehouseStockItems.AnyAsync(i =>
                    i.Id != item.Id && i.ShelfLocationId == matchingShelf.Id && i.StockQty > 0, ct)
                    ? "Occupied" : "Available";
                matchingShelf.Version++;
            }
        }
        else if (item.ShelfLocation is not null)
        {
            if (item.ShelfLocation.Status != "Unavailable / Maintenance")
                item.ShelfLocation.Status = request.StockQty > 0 || await db.WarehouseStockItems.AnyAsync(i =>
                    i.Id != item.Id && i.ShelfLocationId == item.ShelfLocationId && i.StockQty > 0, ct)
                    ? "Occupied" : "Available";
            item.ShelfLocation.Version++;
        }

        if (request.IsQuarantined.HasValue)
            item.IsQuarantined = request.IsQuarantined.Value;

        if (!string.IsNullOrWhiteSpace(request.StaffStorageStatus))
        {
            var nextStatus = request.StaffStorageStatus.Trim();
            if (!AllowedStaffStorageStatuses.Contains(nextStatus))
                throw new WarehouseValidationException(nameof(request.StaffStorageStatus), "Invalid staff storage status.");
            item.StaffStorageStatus = nextStatus;
        }
        else if (!string.IsNullOrWhiteSpace(request.Bin) && item.StaffStorageStatus == "Awaiting Putaway")
        {
            item.StaffStorageStatus = "Stored";
        }

        item.StockQty = request.StockQty;
        item.UpdatedAtUtc = DateTimeOffset.UtcNow;
        item.Version++;

        var detail = string.IsNullOrWhiteSpace(request.Reason)
            ? $"Updated {item.Sku} stock from {previousQty} to {item.StockQty} units (bin: {previousBin} -> {item.Bin})."
            : $"{request.Reason.Trim()} ({item.Sku}: {previousQty} -> {item.StockQty} units, bin {item.Bin}).";

        db.WarehouseAuditLogs.Add(new WarehouseAuditLog
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            Type = previousBin != item.Bin ? "Relocation" : "Receipt",
            Reference = item.Sku,
            Detail = detail,
            Actor = actorUsername,
            Location = $"{item.Zone.Code} · {item.Bin}",
            CreatedAtUtc = DateTimeOffset.UtcNow,
        });

        await db.SaveChangesAsync(ct);

        return ToStockDto(item, item.Zone);
    }

    public async Task<IReadOnlyList<WarehouseZoneDto>> InitializeStandardZonesAsync(
        string actorUsername, CancellationToken ct)
    {
        var existingCodes = await db.WarehouseZones
            .Where(z => z.WarehouseCode == DefaultWarehouseCode)
            .Select(z => z.NormalizedCode)
            .ToListAsync(ct);

        var existingSet = existingCodes.ToHashSet(StringComparer.OrdinalIgnoreCase);
        var missing = CreateBaselineZones()
            .Where(z => !existingSet.Contains(z.NormalizedCode))
            .Select(z =>
            {
                z.OccupiedPallets = 0;
                z.Status = "Normal";
                return z;
            })
            .ToList();

        if (missing.Count > 0)
        {
            db.WarehouseZones.AddRange(missing);
            db.WarehouseAuditLogs.Add(new WarehouseAuditLog
            {
                Id = Guid.NewGuid(),
                WarehouseCode = DefaultWarehouseCode,
                Type = "Location",
                Reference = "WH-ZONES-INIT",
                Detail = $"Initialized {missing.Count} storage zones (Zones A–J) in Central Warehouse.",
                Actor = actorUsername,
                Location = "Central Warehouse (WH_001)",
                CreatedAtUtc = DateTimeOffset.UtcNow,
            });
            await db.SaveChangesAsync(ct);
        }

        return await GetZonesAsync(ct);
    }

    public async Task EnsureBaselineSeededAsync(CancellationToken ct)
    {
        if (await db.WarehouseZones.AnyAsync(z => z.WarehouseCode == DefaultWarehouseCode, ct))
            return;

        var zones = CreateBaselineZones();
        db.WarehouseZones.AddRange(zones);

        var zoneByCode = zones.ToDictionary(z => z.Code);
        var shelves = CreateBaselineShelves(zoneByCode);
        db.WarehouseShelfLocations.AddRange(shelves);

        var shelfByCode = shelves.ToDictionary(s => s.LocationCode);
        var stockItems = CreateBaselineStockItems(zoneByCode, shelfByCode);
        db.WarehouseStockItems.AddRange(stockItems);

        db.WarehouseAuditLogs.Add(new WarehouseAuditLog
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            Type = "Receipt",
            Reference = "WH-INIT",
            Detail = $"Initialized {zones.Count} storage zones, {shelves.Count} shelf locations, and {stockItems.Count} warehouse SKUs in PostgreSQL.",
            Actor = "system",
            Location = "Central Warehouse (WH_001)",
            CreatedAtUtc = DateTimeOffset.UtcNow,
        });

        await db.SaveChangesAsync(ct);
    }

    public bool CanBootstrapLocally()
    {
        if (!environment.IsDevelopment()) return false;
        if (!db.Database.IsNpgsql()) return db.Database.ProviderName == "Microsoft.EntityFrameworkCore.Sqlite";
        var host = new Npgsql.NpgsqlConnectionStringBuilder(db.Database.GetConnectionString()).Host;
        return host is "localhost" or "127.0.0.1" or "::1";
    }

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
        if (item.IsQuarantined) return "Quarantined";
        if (item.StockQty <= 0) return "Out of Stock";
        if (item.StockQty <= item.ReorderLevel) return "Low Stock";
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
            item.Version);

    private static List<WarehouseZone> CreateBaselineZones() =>
    [
        Zone("ZONE-A", "Zone A · Fruits & Vegetables", "Fresh Produce", "🍎", 50, 41, "10°C to 12°C", "Aisles A01 – A06", "Kapila G., Nuwan K.", "Near Capacity", "Chilled ventilation zone for fresh produce, fruits, leafy greens and root vegetables.", 1),
        Zone("ZONE-B", "Zone B · Meat & Seafood", "Cold Storage", "🥩", 40, 28, "0°C to 4°C", "Aisles B01 – B04", "Nimal P., Samantha F.", "Normal", "Strict segregation cold storage for fresh poultry, meat and seafood.", 2),
        Zone("ZONE-C", "Zone C · Grocery & Dry Products", "Dry Storage", "🌾", 120, 104, "Ambient 22°C", "Aisles C01 – C12", "Roshan S., Dileep M.", "Near Capacity", "Heavy-duty high-bay pallet racking for rice, flours, pulses, spices, sugars and cooking oils.", 3),
        Zone("ZONE-D", "Zone D · Dairy & Chilled Products", "Chilled Storage", "🥛", 45, 32, "2°C to 6°C", "Aisles D01 – D04", "Kapila G.", "Normal", "Fresh milk, yogurts, cheeses and butter pallets with continuous digital data-logging.", 4),
        Zone("ZONE-E", "Zone E · Frozen Products", "Freezer", "🧊", 35, 32, "-18°C", "Aisles E01 – E03", "Sunil F.", "Critical", "Blast freezer and deep cold holding for frozen fish, poultry, vegetables and ice creams.", 5),
        Zone("ZONE-F", "Zone F · Bakery & Prepared Food", "Bakery Storage", "🥖", 30, 19, "Ambient 20°C", "Aisles F01 – F03", "Mahesh B.", "Normal", "Artisan breads, pastries, prepared food ingredients and bakery packaging materials.", 6),
        Zone("ZONE-G", "Zone G · Beverages", "Dry / Chilled", "🧃", 60, 42, "Ambient 24°C", "Aisles G01 – G06", "Pradeep R.", "Normal", "Reinforced pallet racking for soft drinks, teas, coffees, juices and mineral water.", 7),
        Zone("ZONE-H", "Zone H · Personal Care & Health", "General Storage", "🧴", 40, 22, "Ambient 22°C", "Aisles H01 – H04", "Anura K.", "Normal", "Secure storage bay for toiletries, skincare, cosmetics, hygiene and health care goods.", 8),
        Zone("ZONE-I", "Zone I · Household Products", "General Storage", "🧼", 50, 38, "Well-ventilated Ambient", "Aisles I01 – I05", "Kasun T.", "Normal", "Isolated storage floor for cleaning supplies, detergents, disinfectants and paper products.", 9),
        Zone("ZONE-J", "Zone J · Other Products", "General Storage", "📦", 60, 46, "Ambient 24°C", "Aisles J01 – J06", "Nalin D., Chaminda P.", "Normal", "General merchandise, seasonal goods, utility crates and miscellaneous retail stock.", 10),
    ];

    private static WarehouseZone Zone(
        string code, string name, string category, string emoji,
        int totalCapacity, int occupiedPallets, string temperature, string aisles,
        string assignedStaff, string status, string description, int sortOrder) =>
        new()
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            Code = code,
            NormalizedCode = code.ToUpperInvariant(),
            Name = name,
            Category = category,
            Emoji = emoji,
            TotalCapacity = totalCapacity,
            OccupiedPallets = occupiedPallets,
            Temperature = temperature,
            Aisles = aisles,
            AssignedStaff = assignedStaff,
            Status = status,
            Description = description,
            SortOrder = sortOrder,
            Version = 1,
        };

    private static List<WarehouseShelfLocation> CreateBaselineShelves(Dictionary<string, WarehouseZone> zones) =>
    [
        Shelf("A-R01-S03", zones["ZONE-A"], "01", "03", "Bin A01", "Occupied", "Kapila Gamage"),
        Shelf("A-R02-S01", zones["ZONE-A"], "02", "01", "Bin A02", "Occupied", "Nuwan Kumara"),
        Shelf("A-R03-S02", zones["ZONE-A"], "03", "02", "Bin A03", "Available", "Nuwan Kumara"),
        Shelf("B-R01-S02", zones["ZONE-B"], "01", "02", "Bin B04", "Occupied", "Samantha Fernando"),
        Shelf("B-R02-S04", zones["ZONE-B"], "02", "04", "Bin B05", "Available", "Nimal Perera"),
        Shelf("C-R01-S05", zones["ZONE-C"], "01", "05", "Bin C05", "Occupied", "Dileep Madushan"),
        Shelf("C-R02-S03", zones["ZONE-C"], "02", "03", "Bin C03", "Occupied", "Roshan Silva"),
        Shelf("C-R04-S02", zones["ZONE-C"], "04", "02", "Bin C02", "Occupied", "Roshan Silva"),
        Shelf("C-R05-S08", zones["ZONE-C"], "05", "08", "Bin C08", "Occupied", "Dileep Madushan"),
        Shelf("C-R07-S11", zones["ZONE-C"], "07", "11", "Bin C11", "Available", "Dileep Madushan"),
        Shelf("D-R02-S01", zones["ZONE-D"], "02", "01", "Bin D01", "Occupied", "Kapila Gamage"),
        Shelf("D-R04-S03", zones["ZONE-D"], "04", "03", "Bin D03", "Available", "Kapila Gamage"),
        Shelf("E-R01-S02", zones["ZONE-E"], "01", "02", "Bin E02", "Occupied", "Sunil Fernando"),
        Shelf("F-R01-S01", zones["ZONE-F"], "01", "01", "Bin F01", "Available", "Mahesh Bandara"),
        Shelf("G-R03-S01", zones["ZONE-G"], "03", "01", "Bin G01", "Occupied", "Pradeep Ratnayake"),
        Shelf("H-R01-S04", zones["ZONE-H"], "01", "04", "Bin H04", "Available", "Anura Kumara"),
        Shelf("I-R04-S02", zones["ZONE-I"], "04", "02", "Bin I02", "Occupied", "Kasun Thilakarathne"),
        Shelf("J-R01-S01", zones["ZONE-J"], "01", "01", "Bin J01", "Available", "Chaminda Perera"),
    ];

    private static WarehouseShelfLocation Shelf(
        string code, WarehouseZone zone, string rack, string shelf, string bin, string status, string staff) =>
        new()
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            LocationCode = code,
            NormalizedLocationCode = code.ToUpperInvariant(),
            ZoneId = zone.Id,
            Rack = rack,
            Shelf = shelf,
            Bin = bin,
            Status = status,
            AssignedStaff = staff,
            Version = 1,
        };

    private static List<WarehouseStockItem> CreateBaselineStockItems(
        Dictionary<string, WarehouseZone> zones,
        Dictionary<string, WarehouseShelfLocation> shelves) =>
    [
        Item("SKU-R25", "4790123456796", "Keeri Samba Rice 5kg", "Grains & Staples", "Lanka Foods", zones["ZONE-C"], shelves["C-R04-S02"], "Rack 04", "Bin C02", 280, 100, "R-2810", "2027-02-28", 1450m, "Stored"),
        Item("SKU-M01", "4790123456789", "Rich Life Fresh Milk 1L", "Dairy & Chilled", "Lanka Dairy Co.", zones["ZONE-D"], shelves["D-R02-S01"], "Rack 02", "Bin D01", 24, 60, "M-2710", "2026-11-28", 390m, "Needs Relocation"),
        Item("SKU-SUG", "4790123456864", "White Sugar 1kg Pack", "Grains & Staples", "Lanka Sugar", zones["ZONE-C"], shelves["C-R01-S05"], "Rack 01", "Bin C05", 18, 50, "SU-119", "2027-08-15", 280m, "Stored"),
        Item("SKU-TEA", "4790123456833", "Zesta Premium BOPF Tea 200g", "Beverages", "Hill Country Tea", zones["ZONE-G"], shelves["G-R03-S01"], "Rack 03", "Bin G01", 94, 40, "T-992", "2027-10-12", 460m, "Stored"),
        Item("SKU-FLR", "4790123456857", "Prima Superior Wheat Flour 1kg", "Baking & Flour", "Prima Ceylon", zones["ZONE-C"], shelves["C-R05-S08"], "Rack 05", "Bin C08", 12, 50, "FL-402", "2026-12-10", 230m, "Stored"),
        Item("SKU-EGG", "4790123456819", "Fresh Farm Brown Eggs (10-pack)", "Dairy & Chilled", "Farm Fresh", zones["ZONE-D"], shelves["D-R04-S03"], "Rack 04", "Bin D03", 0, 30, "EG-081", "2026-11-25", 480m, "Awaiting Putaway"),
        Item("SKU-OIL", "4790123456840", "Fortune Cooking Oil 1L Bottle", "Pantry Oils", "Ceylon Foods", zones["ZONE-C"], shelves["C-R02-S03"], "Rack 02", "Bin C03", 145, 50, "OL-512", "2027-05-18", 890m, "Stored"),
        Item("SKU-CHK", "4790123456903", "Freezer Fresh Whole Chicken 1kg", "Meat & Seafood", "Bairaha Farms", zones["ZONE-B"], shelves["B-R01-S02"], "Chiller B1", "Bin B04", 65, 40, "CH-331", "2026-11-29", 1150m, "Stored"),
        Item("SKU-APP", "4790123456902", "Crisp Royal Gala Apples (Box 5kg)", "Fruits & Veg", "Lanka Agro Fresh", zones["ZONE-A"], shelves["A-R01-S03"], "Cooler A2", "Bin A01", 8, 25, "AP-102", "2026-11-26", 3200m, "Stored"),
        Item("SKU-DET", "4790123456882", "Sunlight Detergent Powder 1kg", "Household", "Unilever Lanka", zones["ZONE-I"], shelves["I-R04-S02"], "Rack 04", "Bin I02", 210, 80, "DT-882", "2028-01-01", 420m, "Stored"),
        Item("SKU-FSH", "4790123456904", "Ocean Fresh Sailfish Slices 500g", "Meat & Seafood", "CoolChain Lanka", zones["ZONE-E"], shelves["E-R01-S02"], "Freezer E1", "Bin E02", 35, 30, "SF-204", "2027-01-14", 1400m, "Stored"),
        Item("SKU-BCT", "4790123456771", "Maliban Chocolate Cream Biscuit", "Snacks & Biscuits", "Maliban Biscuits", zones["ZONE-C"], shelves["C-R07-S11"], "Rack 07", "Bin C11", 0, 40, "MC-771", "2027-04-10", 180m, "Awaiting Putaway"),
    ];

    private static WarehouseStockItem Item(
        string sku, string barcode, string name, string category, string supplier,
        WarehouseZone zone, WarehouseShelfLocation shelf, string rack, string bin,
        int stockQty, int reorderLevel, string batch, string expiryIso, decimal priceLkr, string staffStatus) =>
        new()
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            Sku = sku,
            NormalizedSku = sku.ToUpperInvariant(),
            Barcode = barcode,
            Name = name,
            Category = category,
            Supplier = supplier,
            ZoneId = zone.Id,
            ShelfLocationId = shelf.Id,
            Rack = rack,
            Bin = bin,
            StockQty = stockQty,
            ReorderLevel = reorderLevel,
            BatchNumber = batch,
            ExpiryDate = DateOnly.Parse(expiryIso, CultureInfo.InvariantCulture),
            UnitPriceLkr = priceLkr,
            IsQuarantined = false,
            StaffStorageStatus = staffStatus,
            UpdatedAtUtc = DateTimeOffset.UtcNow,
            Version = 1,
        };
}
