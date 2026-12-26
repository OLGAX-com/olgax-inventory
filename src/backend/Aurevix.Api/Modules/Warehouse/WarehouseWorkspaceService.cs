using System.Globalization;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Warehouse.Contracts;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse;

/// <summary>Domain validation failure mapped to HTTP 400 Bad Request with field attribution.</summary>
public sealed class WarehouseValidationException(string field, string message)
    : Exception(message)
{
    public string Field { get; } = field;
}

/// <summary>Concurrency or state conflict mapped to HTTP 409 Conflict.</summary>
public sealed class WarehouseConflictException(string message) : Exception(message);

/// <summary>Missing warehouse resource failure mapped to HTTP 404 Not Found.</summary>
public sealed class WarehouseNotFoundException(string message) : Exception(message);

/// <summary>
/// Manages Central Warehouse physical stock, zones, shelf bins, intake history ledger, and audit codes.
/// </summary>
public sealed class WarehouseWorkspaceService(
    ApplicationDbContext db,
    IHostEnvironment environment)
{
    private const string DefaultWarehouseCode = WarehouseDefaults.DefaultWarehouseCode;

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

    /// <summary>Loads warehouse zones, shelf locations, inventory items, and recent audit activity.</summary>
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

        var items = (await db.WarehouseStockItems
            .AsNoTracking()
            .Where(i => i.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct))
            .OrderByDescending(i => i.UpdatedAtUtc)
            .ThenBy(i => i.Sku)
            .ToList();

        var logs = (await db.WarehouseAuditLogs
            .AsNoTracking()
            .Where(l => l.WarehouseCode == DefaultWarehouseCode && (activityOwner == null || l.Actor == activityOwner))
            .ToListAsync(ct))
            .OrderByDescending(l => l.CreatedAtUtc)
            .Take(50)
            .ToList();

        var auditCodes = await EnsureAndResolveAuditCodesAsync(ct);
        var actorNames = await ResolveActorDisplayNamesAsync(logs.Select(l => l.Actor), ct);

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
            l.Id,
            l.Type,
            l.Reference,
            l.Detail,
            l.Actor,
            l.Location,
            l.CreatedAtUtc,
            auditCodes.GetValueOrDefault(l.Id),
            actorNames.GetValueOrDefault(l.Actor, l.Actor))).ToList();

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

    /// <summary>Lists all configured storage zones for the active warehouse.</summary>
    public async Task<IReadOnlyList<WarehouseZoneDto>> GetZonesAsync(CancellationToken ct)
        => (await GetOverviewAsync(ct)).Zones;

    /// <summary>Lists shelf locations across zones with optional filtering by zone code.</summary>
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

    /// <summary>Creates a new storage shelf/bin location after validating capacity and duplicate codes.</summary>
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
        if (bin.Length > WarehouseLimits.BinLength)
        {
            throw new WarehouseValidationException(
                nameof(request.Bin),
                $"Generated bin name cannot exceed {WarehouseLimits.BinLength} characters. Provide a shorter shelf or bin name."
            );
        }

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

    /// <summary>Updates shelf zone assignment, bin status, capacity limits, or product mapping.</summary>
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

    /// <summary>Returns all warehouse inventory items ordered by update recency and stock balance.</summary>
    public async Task<IReadOnlyList<WarehouseStockItemDto>> GetInventoryAsync(CancellationToken ct)
        => (await GetOverviewAsync(ct)).Inventory;

    /// <summary>Adjusts inventory stock quantity, expiry date, or zone allocation from warehouse operations.</summary>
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

        if (!string.IsNullOrWhiteSpace(request.ExpiryDate))
        {
            if (!DateOnly.TryParse(request.ExpiryDate.Trim(), CultureInfo.InvariantCulture, DateTimeStyles.None, out var parsedExpiry))
                throw new WarehouseValidationException(nameof(request.ExpiryDate), "Enter a valid expiry date (YYYY-MM-DD).");
            item.ExpiryDate = parsedExpiry;
        }
        if (!string.IsNullOrWhiteSpace(request.Category))
        {
            item.Category = request.Category.Trim();
        }
        if (request.UnitPriceLkr.HasValue && request.UnitPriceLkr.Value >= 0)
        {
            item.UnitPriceLkr = request.UnitPriceLkr.Value;
        }
        if (!string.IsNullOrWhiteSpace(request.BatchNumber))
        {
            item.BatchNumber = request.BatchNumber.Trim();
        }
        if (!string.IsNullOrWhiteSpace(request.Manufacturer) && request.Manufacturer.Trim() != "Scanned Inbound")
        {
            item.Supplier = request.Manufacturer.Trim();
        }

        await EnsureStockEntrySchemaAsync(ct);

        var nowUtc = DateTimeOffset.UtcNow;
        item.StockQty = request.StockQty;
        item.UpdatedAtUtc = nowUtc;
        item.Version++;

        var deltaQty = item.StockQty - previousQty;
        var entryTotal = Math.Abs(deltaQty) * item.UnitPriceLkr;
        var entryExpiry = item.ExpiryDate?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) ?? "N/A";
        var detail = string.IsNullOrWhiteSpace(request.Reason)
            ? $"Updated {item.Sku} stock from {previousQty} to {item.StockQty} units (bin: {previousBin} -> {item.Bin})."
            : $"{request.Reason.Trim()} ({item.Sku}: {previousQty} -> {item.StockQty} units, bin {item.Bin}).";

        var stockActors = await ResolveActorDisplayNamesAsync([actorUsername], ct);
        var staffDisplay = stockActors.GetValueOrDefault(actorUsername, actorUsername);

        db.WarehouseStockEntries.Add(new WarehouseStockEntryRecord
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            Sku = item.Sku,
            Barcode = item.Barcode,
            ProductName = item.Name,
            EntryType = deltaQty > 0 ? "Scan Restock" : deltaQty < 0 ? "Stock Reduction" : "Stock Update",
            AddedQty = deltaQty,
            StockBefore = previousQty,
            StockAfter = item.StockQty,
            UnitPriceLkr = item.UnitPriceLkr,
            TotalPriceLkr = entryTotal,
            ExpiryDate = entryExpiry,
            ZoneCode = item.Zone.Code,
            LocationSummary = $"{item.Zone.Code} · {item.Bin}",
            Actor = staffDisplay,
            Notes = detail,
            BrandName = request.BrandName?.Trim() ?? string.Empty,
            Manufacturer = string.IsNullOrWhiteSpace(request.Manufacturer) ? item.Supplier : request.Manufacturer.Trim(),
            NetWeight = request.NetWeight?.Trim() ?? string.Empty,
            Variant = request.Variant?.Trim() ?? string.Empty,
            CountryOfRegistration = request.CountryOfRegistration?.Trim() ?? string.Empty,
            Department = request.Department?.Trim() ?? string.Empty,
            BatchNumber = string.IsNullOrWhiteSpace(request.BatchNumber) ? item.BatchNumber : request.BatchNumber.Trim(),
            RecordedAtUtc = nowUtc,
        });

        db.WarehouseAuditLogs.Add(new WarehouseAuditLog
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            Type = previousBin != item.Bin ? "Relocation" : "Receipt",
            Reference = item.Sku,
            Detail = detail,
            Actor = actorUsername,
            Location = $"{item.Zone.Code} · {item.Bin}",
            CreatedAtUtc = nowUtc,
        });

        await db.SaveChangesAsync(ct);

        return ToStockDto(item, item.Zone);
    }

    /// <summary>Updates the minimum reorder threshold level configured for a warehouse SKU.</summary>
    public async Task<WarehouseStockItemDto> UpdateReorderLevelAsync(
        string sku, UpdateReorderLevelRequest request, string actorUsername, CancellationToken ct)
    {
        var normalizedSku = sku.Trim().ToUpperInvariant();
        var item = await db.WarehouseStockItems
            .Include(i => i.Zone)
            .SingleOrDefaultAsync(i => i.WarehouseCode == DefaultWarehouseCode && i.NormalizedSku == normalizedSku, ct);

        if (item is null)
            throw new WarehouseNotFoundException($"Warehouse SKU '{sku}' was not found.");

        if (request.Version.HasValue && item.Version != request.Version.Value)
            throw new WarehouseConflictException($"Stock record for '{sku}' changed in another session. Reload and retry.");

        if (request.ReorderLevel < 0)
            throw new WarehouseValidationException(nameof(request.ReorderLevel), "Reorder level must be zero or greater.");

        var previousReorder = item.ReorderLevel;
        item.ReorderLevel = request.ReorderLevel;
        item.Version++;

        var nextStatus = ComputeManagerStatus(item);
        db.WarehouseAuditLogs.Add(new WarehouseAuditLog
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            Type = "Reorder Threshold",
            Reference = item.Sku,
            Detail = $"Updated {item.Sku} reorder threshold from {previousReorder} to {item.ReorderLevel} units (status: {nextStatus}).",
            Actor = actorUsername,
            Location = $"{item.Zone.Code} · {item.Bin}",
            CreatedAtUtc = DateTimeOffset.UtcNow,
        });

        await db.SaveChangesAsync(ct);
        return ToStockDto(item, item.Zone);
    }

    /// <summary>Returns the chronological ledger of stock additions, corrections, and write-offs for a SKU.</summary>
    public async Task<IReadOnlyList<WarehouseStockEntryDto>> GetStockHistoryAsync(
        string sku, CancellationToken ct)
    {
        await EnsureStockEntrySchemaAsync(ct);

        var normalizedSku = sku.Trim().ToUpperInvariant();
        var item = await db.WarehouseStockItems
            .AsNoTracking()
            .Include(i => i.Zone)
            .SingleOrDefaultAsync(i => i.WarehouseCode == DefaultWarehouseCode && i.NormalizedSku == normalizedSku, ct);

        if (item is null)
            throw new WarehouseNotFoundException($"Warehouse SKU '{sku}' was not found.");

        var rawEntries = await db.WarehouseStockEntries
            .AsNoTracking()
            .Where(e => e.WarehouseCode == DefaultWarehouseCode && e.Sku == item.Sku)
            .ToListAsync(ct);

        var rawEntryActors = await ResolveActorDisplayNamesAsync(
            rawEntries.Select(e => e.Actor).Where(a => !string.IsNullOrWhiteSpace(a) && !a.Contains("Checked by", StringComparison.Ordinal)),
            ct);

        var entries = rawEntries
            .Select(e => new WarehouseStockEntryDto(
                e.Id,
                e.Sku,
                e.Barcode,
                e.ProductName,
                e.EntryType,
                e.AddedQty,
                e.StockBefore,
                e.StockAfter,
                e.UnitPriceLkr,
                $"LKR {e.UnitPriceLkr.ToString("N0", CultureInfo.InvariantCulture)}",
                e.TotalPriceLkr,
                $"LKR {e.TotalPriceLkr.ToString("N0", CultureInfo.InvariantCulture)}",
                e.ExpiryDate,
                e.ZoneCode,
                e.LocationSummary,
                rawEntryActors.GetValueOrDefault(e.Actor, e.Actor),
                e.Notes,
                e.RecordedAtUtc,
                string.IsNullOrWhiteSpace(e.BrandName) ? null : e.BrandName,
                string.IsNullOrWhiteSpace(e.Manufacturer) ? item.Supplier : e.Manufacturer,
                string.IsNullOrWhiteSpace(e.NetWeight) ? null : e.NetWeight,
                string.IsNullOrWhiteSpace(e.Variant) ? null : e.Variant,
                string.IsNullOrWhiteSpace(e.CountryOfRegistration) ? null : e.CountryOfRegistration,
                string.IsNullOrWhiteSpace(e.Department) ? null : e.Department,
                string.IsNullOrWhiteSpace(e.BatchNumber) ? item.BatchNumber : e.BatchNumber))
            .ToList();

        // Include any approved stock correction requests that predate stock-entry logging
        // so manager-approved adjustments always appear in product history with staff, date/time, and reason.
        var approvedAdjustments = await db.WarehouseStockAdjustments
            .AsNoTracking()
            .Where(a => a.WarehouseCode == DefaultWarehouseCode && a.Status == "Approved" && a.Sku == item.Sku)
            .ToListAsync(ct);

        if (approvedAdjustments.Count > 0)
        {
            var missingAdjustments = approvedAdjustments
                .Where(a => !entries.Any(e => e.Notes.StartsWith(a.AdjustmentCode + ":", StringComparison.OrdinalIgnoreCase)))
                .ToList();

            if (missingAdjustments.Count > 0)
            {
                var missingCodes = missingAdjustments.Select(a => a.AdjustmentCode).ToList();
                var approvalLogs = (await db.WarehouseAuditLogs
                    .AsNoTracking()
                    .Where(l => l.WarehouseCode == DefaultWarehouseCode && l.Type == "Adjustment" && missingCodes.Contains(l.Reference))
                    .ToListAsync(ct))
                    .OrderByDescending(l => l.CreatedAtUtc)
                    .ToList();

                var usernames = missingAdjustments.Select(a => a.ReportedBy)
                    .Concat(approvalLogs.Select(l => l.Actor))
                    .Where(u => !string.IsNullOrWhiteSpace(u))
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .ToList();

                var displayMap = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
                if (usernames.Count > 0)
                {
                    var profiles = await db.WarehouseUserProfiles
                        .AsNoTracking()
                        .Where(p => usernames.Contains(p.Username))
                        .Select(p => new { p.Username, p.DisplayName, p.FirstName, p.LastName })
                        .ToListAsync(ct);
                    foreach (var p in profiles)
                    {
                        var full = !string.IsNullOrWhiteSpace(p.DisplayName)
                            ? p.DisplayName.Trim()
                            : $"{p.FirstName} {p.LastName}".Trim();
                        if (!string.IsNullOrWhiteSpace(full)) displayMap[p.Username] = full;
                    }

                    var users = await db.Users
                        .AsNoTracking()
                        .Where(u => u.UserName != null && usernames.Contains(u.UserName))
                        .Select(u => new { u.UserName, u.FullName })
                        .ToListAsync(ct);
                    foreach (var u in users)
                    {
                        if (u.UserName is not null && !displayMap.ContainsKey(u.UserName) && !string.IsNullOrWhiteSpace(u.FullName))
                            displayMap[u.UserName] = u.FullName.Trim();
                    }
                }

                var itemExpiry = item.ExpiryDate?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) ?? "N/A";
                foreach (var adj in missingAdjustments)
                {
                    var approvalLog = approvalLogs.FirstOrDefault(l =>
                        string.Equals(l.Reference, adj.AdjustmentCode, StringComparison.OrdinalIgnoreCase) &&
                        l.Detail.StartsWith("Approved adjustment", StringComparison.OrdinalIgnoreCase));
                    var staffName = displayMap.GetValueOrDefault(adj.ReportedBy, adj.ReportedBy);
                    var managerName = approvalLog is not null
                        ? displayMap.GetValueOrDefault(approvalLog.Actor, approvalLog.Actor)
                        : null;
                    var actorText = managerName is not null
                        ? $"Checked by {staffName} · Approved by {managerName}"
                        : $"Checked by {staffName}";
                    var delta = adj.CountedQty - adj.RecordedQty;
                    var totalVal = Math.Abs(delta) * item.UnitPriceLkr;
                    var recordedAt = approvalLog?.CreatedAtUtc ?? adj.CreatedAtUtc;

                    entries.Add(new WarehouseStockEntryDto(
                        adj.Id,
                        item.Sku,
                        item.Barcode,
                        item.Name,
                        delta >= 0 ? "Stock Correction (+)" : "Stock Correction (-)",
                        delta,
                        adj.RecordedQty,
                        adj.CountedQty,
                        item.UnitPriceLkr,
                        $"LKR {item.UnitPriceLkr.ToString("N0", CultureInfo.InvariantCulture)}",
                        totalVal,
                        $"LKR {totalVal.ToString("N0", CultureInfo.InvariantCulture)}",
                        itemExpiry,
                        item.Zone.Code,
                        $"{item.Zone.Code} · {item.Bin}",
                        actorText,
                        $"{adj.AdjustmentCode}: {adj.Reason}",
                        recordedAt));
                }
            }
        }

        // Include any approved damaged/expired reports missing from WarehouseStockEntries
        var approvedExceptions = await db.WarehouseExceptionRecords
            .AsNoTracking()
            .Where(e => e.WarehouseCode == DefaultWarehouseCode && e.ManagerStatus == "Approved" && e.Sku == item.Sku)
            .ToListAsync(ct);

        if (approvedExceptions.Count > 0)
        {
            var missingExceptions = approvedExceptions
                .Where(e => !entries.Any(ent => ent.Notes.StartsWith(e.ExceptionCode + ":", StringComparison.OrdinalIgnoreCase)))
                .ToList();

            if (missingExceptions.Count > 0)
            {
                var excCodes = missingExceptions.Select(e => e.ExceptionCode).ToList();
                var excLogs = (await db.WarehouseAuditLogs
                    .AsNoTracking()
                    .Where(l => l.WarehouseCode == DefaultWarehouseCode && l.Type == "Exception" && excCodes.Contains(l.Reference))
                    .ToListAsync(ct))
                    .OrderByDescending(l => l.CreatedAtUtc)
                    .ToList();

                var excDisplayMap = await ResolveActorDisplayNamesAsync(
                    missingExceptions.Select(e => e.ReportedBy).Concat(excLogs.Select(l => l.Actor)),
                    ct);
                var itemExpiryStr = item.ExpiryDate?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) ?? "N/A";

                foreach (var exc in missingExceptions)
                {
                    var approvalLog = excLogs.FirstOrDefault(l =>
                        string.Equals(l.Reference, exc.ExceptionCode, StringComparison.OrdinalIgnoreCase) &&
                        l.Detail.StartsWith("Approved", StringComparison.OrdinalIgnoreCase));
                    var staffName = excDisplayMap.GetValueOrDefault(exc.ReportedBy, exc.ReportedBy);
                    var managerName = approvalLog is not null
                        ? excDisplayMap.GetValueOrDefault(approvalLog.Actor, approvalLog.Actor)
                        : null;
                    var isStored =
                        string.Equals(exc.Source, "Within the Warehouse", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(exc.Source, "Stored stock", StringComparison.OrdinalIgnoreCase);
                    var isExpired = exc.ExceptionType.Contains("Expir", StringComparison.OrdinalIgnoreCase);
                    var delta = isStored ? -Math.Max(0, exc.Quantity) : 0;
                    var totalVal = Math.Abs(delta) * item.UnitPriceLkr;
                    var recordedAt = approvalLog?.CreatedAtUtc ?? exc.CreatedAtUtc;

                    entries.Add(new WarehouseStockEntryDto(
                        exc.Id,
                        item.Sku,
                        item.Barcode,
                        item.Name,
                        isExpired ? "Expired Write-off (-)" : "Damaged Write-off (-)",
                        delta,
                        item.StockQty - delta,
                        item.StockQty,
                        item.UnitPriceLkr,
                        $"LKR {item.UnitPriceLkr.ToString("N0", CultureInfo.InvariantCulture)}",
                        totalVal,
                        $"LKR {totalVal.ToString("N0", CultureInfo.InvariantCulture)}",
                        exc.ExpiryDate ?? itemExpiryStr,
                        item.Zone.Code,
                        $"{item.Zone.Code} · {item.Bin}",
                        managerName is not null ? $"Checked by {staffName} · Approved by {managerName}" : $"Checked by {staffName}",
                        $"{exc.ExceptionCode}: Removed {exc.Quantity} due to {exc.ExceptionType} ({exc.Source}).",
                        recordedAt));
                }
            }
        }

        if (entries.Count > 0)
            return entries.OrderByDescending(e => e.RecordedAtUtc).ToList();

        var totalBaseline = item.StockQty * item.UnitPriceLkr;
        var expiryStr = item.ExpiryDate?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) ?? "N/A";
        return
        [
            new WarehouseStockEntryDto(
                item.Id,
                item.Sku,
                item.Barcode,
                item.Name,
                "Initial Stock Record",
                item.StockQty,
                0,
                item.StockQty,
                item.UnitPriceLkr,
                $"LKR {item.UnitPriceLkr.ToString("N0", CultureInfo.InvariantCulture)}",
                totalBaseline,
                $"LKR {totalBaseline.ToString("N0", CultureInfo.InvariantCulture)}",
                expiryStr,
                item.Zone.Code,
                $"{item.Zone.Code} · {item.Bin}",
                "Warehouse System",
                $"Current recorded balance ({item.StockQty} units) under {item.Zone.Name}.",
                item.UpdatedAtUtc),
        ];
    }

    /// <summary>Records an incoming scanned/manual product entry into warehouse stock and storage location tables.</summary>
    public async Task<WarehouseStockItemDto> AddScannedProductAsync(
        CreateScannedStockItemRequest request, string actorUsername, CancellationToken ct)
    {
        await EnsureStockEntrySchemaAsync(ct);

        var sku = request.Sku.Trim().ToUpperInvariant();
        var barcode = request.Barcode.Trim();
        var name = request.Name.Trim();

        if (string.IsNullOrWhiteSpace(sku))
            throw new WarehouseValidationException(nameof(request.Sku), "SKU is required.");
        if (string.IsNullOrWhiteSpace(barcode))
            throw new WarehouseValidationException(nameof(request.Barcode), "Barcode is required.");
        if (string.IsNullOrWhiteSpace(name))
            throw new WarehouseValidationException(nameof(request.Name), "Product name is required.");

        var allStock = await db.WarehouseStockItems
            .Include(i => i.Zone)
            .Include(i => i.ShelfLocation)
            .Where(i => i.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct);

        var existingBySku = allStock.FirstOrDefault(i => i.NormalizedSku == sku);
        var existingByBarcode = allStock.FirstOrDefault(i => i.Barcode == barcode);
        var existingByName = allStock.FirstOrDefault(i => string.Equals(i.Name.Trim(), name, StringComparison.OrdinalIgnoreCase));

        WarehouseStockItem? mergeTarget = null;
        if (existingBySku is not null)
        {
            if (!string.Equals(existingBySku.Barcode, barcode, StringComparison.OrdinalIgnoreCase) &&
                !string.Equals(existingBySku.Name.Trim(), name, StringComparison.OrdinalIgnoreCase))
            {
                throw new WarehouseConflictException($"SKU '{sku}' already exists in warehouse inventory.");
            }
            mergeTarget = existingBySku;
        }
        else if (existingByBarcode is not null)
        {
            if (!string.Equals(existingByBarcode.Name.Trim(), name, StringComparison.OrdinalIgnoreCase))
            {
                throw new WarehouseConflictException($"Barcode '{barcode}' is already assigned to an existing inventory item.");
            }
            mergeTarget = existingByBarcode;
        }
        else if (existingByName is not null)
        {
            mergeTarget = existingByName;
        }

        var normZone = NormalizeZoneLookup(request.ZoneCode);
        var zone = await db.WarehouseZones
            .SingleOrDefaultAsync(z => z.WarehouseCode == DefaultWarehouseCode && z.NormalizedCode == normZone, ct);
        if (zone is null)
        {
            var baseline = CreateBaselineZones().SingleOrDefault(z => z.NormalizedCode == normZone);
            if (baseline is null)
                throw new WarehouseValidationException(nameof(request.ZoneCode), $"Storage zone '{request.ZoneCode}' does not exist.");
            db.WarehouseZones.Add(baseline);
            zone = baseline;
        }

        WarehouseShelfLocation? shelf = null;
        if (!string.IsNullOrWhiteSpace(request.LocationCode))
        {
            var locTrim = request.LocationCode.Trim();
            var locUpper = locTrim.ToUpperInvariant();
            shelf = await db.WarehouseShelfLocations.SingleOrDefaultAsync(
                s => s.WarehouseCode == DefaultWarehouseCode && s.ZoneId == zone.Id &&
                     (s.NormalizedLocationCode == locUpper || s.Bin == locTrim), ct);
            if (shelf is null)
                throw new WarehouseValidationException(nameof(request.LocationCode), $"Storage location '{locTrim}' was not found in {zone.Name}.");
            if (shelf.Status == "Unavailable / Maintenance")
                throw new WarehouseValidationException(nameof(request.LocationCode), "This shelf location is unavailable.");
            if (request.StockQty > 0)
            {
                shelf.Status = "Occupied";
                shelf.Version++;
            }
        }

        DateOnly? parsedExpiry = null;
        if (!string.IsNullOrWhiteSpace(request.ExpiryDate))
        {
            if (!DateOnly.TryParse(request.ExpiryDate.Trim(), CultureInfo.InvariantCulture, DateTimeStyles.None, out var expiry))
                throw new WarehouseValidationException(nameof(request.ExpiryDate), "Enter a valid expiry date (YYYY-MM-DD).");
            parsedExpiry = expiry;
        }

        var nowUtc = DateTimeOffset.UtcNow;
        var expiryLabel = parsedExpiry?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) ?? "N/A";

        var scanActors = await ResolveActorDisplayNamesAsync([actorUsername], ct);
        var scanActorName = scanActors.GetValueOrDefault(actorUsername, actorUsername);

        if (mergeTarget is not null)
        {
            var prevQty = mergeTarget.StockQty;
            mergeTarget.StockQty += request.StockQty;
            if (parsedExpiry.HasValue)
                mergeTarget.ExpiryDate = parsedExpiry;
            if (request.UnitPriceLkr > 0)
                mergeTarget.UnitPriceLkr = request.UnitPriceLkr;
            if (!string.IsNullOrWhiteSpace(request.Supplier) && request.Supplier.Trim() != "Scanned Inbound")
                mergeTarget.Supplier = request.Supplier.Trim();
            if (!string.IsNullOrWhiteSpace(request.Category))
                mergeTarget.Category = request.Category.Trim();
            if (!string.IsNullOrWhiteSpace(request.BatchNumber))
                mergeTarget.BatchNumber = request.BatchNumber.Trim();
            if (shelf is not null)
            {
                mergeTarget.ZoneId = zone.Id;
                mergeTarget.Zone = zone;
                mergeTarget.ShelfLocationId = shelf.Id;
                mergeTarget.ShelfLocation = shelf;
                mergeTarget.Rack = shelf.Rack;
                mergeTarget.Bin = shelf.Bin;
                if (mergeTarget.StockQty > 0)
                    mergeTarget.StaffStorageStatus = "Stored";
            }
            mergeTarget.UpdatedAtUtc = nowUtc;
            mergeTarget.Version++;

            var effectivePrice = request.UnitPriceLkr > 0 ? request.UnitPriceLkr : mergeTarget.UnitPriceLkr;
            var totalBatchPrice = request.StockQty * effectivePrice;
            var mergeZone = mergeTarget.Zone ?? zone;

            db.WarehouseStockEntries.Add(new WarehouseStockEntryRecord
            {
                Id = Guid.NewGuid(),
                WarehouseCode = DefaultWarehouseCode,
                Sku = mergeTarget.Sku,
                Barcode = mergeTarget.Barcode,
                ProductName = mergeTarget.Name,
                EntryType = "Scan Restock",
                AddedQty = request.StockQty,
                StockBefore = prevQty,
                StockAfter = mergeTarget.StockQty,
                UnitPriceLkr = effectivePrice,
                TotalPriceLkr = totalBatchPrice,
                ExpiryDate = mergeTarget.ExpiryDate?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) ?? expiryLabel,
                ZoneCode = mergeZone.Code,
                LocationSummary = $"{mergeZone.Code} · {mergeTarget.Bin}",
                Actor = scanActorName,
                Notes = $"Added +{request.StockQty} units under existing product ({prevQty} -> {mergeTarget.StockQty} units).",
                BrandName = request.BrandName?.Trim() ?? string.Empty,
                Manufacturer = string.IsNullOrWhiteSpace(request.Manufacturer) ? mergeTarget.Supplier : request.Manufacturer.Trim(),
                NetWeight = request.NetWeight?.Trim() ?? string.Empty,
                Variant = request.Variant?.Trim() ?? string.Empty,
                CountryOfRegistration = request.CountryOfRegistration?.Trim() ?? string.Empty,
                Department = request.Department?.Trim() ?? string.Empty,
                BatchNumber = string.IsNullOrWhiteSpace(request.BatchNumber) ? mergeTarget.BatchNumber : request.BatchNumber.Trim(),
                RecordedAtUtc = nowUtc,
            });

            db.WarehouseAuditLogs.Add(new WarehouseAuditLog
            {
                Id = Guid.NewGuid(),
                WarehouseCode = DefaultWarehouseCode,
                Type = "Scan Restock",
                Reference = mergeTarget.Sku,
                Detail = $"Scanned {mergeTarget.Name} (+{request.StockQty} units, total {mergeTarget.StockQty} units @ LKR {effectivePrice:N0}).",
                Actor = actorUsername,
                Location = $"{mergeZone.Code} · {mergeTarget.Bin}",
                CreatedAtUtc = nowUtc,
            });

            await db.SaveChangesAsync(ct);
            return ToStockDto(mergeTarget, mergeZone);
        }

        var batch = string.IsNullOrWhiteSpace(request.BatchNumber)
            ? $"SCN-{DateTime.UtcNow:yyyyMMdd}"
            : request.BatchNumber.Trim();
        var category = string.IsNullOrWhiteSpace(request.Category) ? zone.Category : request.Category.Trim();
        var supplier = string.IsNullOrWhiteSpace(request.Supplier) ? "Scanned Inbound" : request.Supplier.Trim();
        var rack = shelf?.Rack ?? "Receiving";
        var bin = shelf?.Bin ?? "Staging";
        var staffStatus = shelf is not null && request.StockQty > 0 ? "Stored" : "Awaiting Putaway";

        var item = new WarehouseStockItem
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            Sku = sku,
            NormalizedSku = sku,
            Barcode = barcode,
            Name = name,
            Category = category,
            Supplier = supplier,
            ZoneId = zone.Id,
            ShelfLocationId = shelf?.Id,
            Rack = rack,
            Bin = bin,
            StockQty = request.StockQty,
            ReorderLevel = request.ReorderLevel,
            BatchNumber = batch,
            ExpiryDate = parsedExpiry,
            UnitPriceLkr = request.UnitPriceLkr,
            IsQuarantined = false,
            StaffStorageStatus = staffStatus,
            UpdatedAtUtc = nowUtc,
            Version = 1,
        };

        db.WarehouseStockItems.Add(item);
        db.WarehouseStockEntries.Add(new WarehouseStockEntryRecord
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            Sku = item.Sku,
            Barcode = item.Barcode,
            ProductName = item.Name,
            EntryType = "Scan Add",
            AddedQty = item.StockQty,
            StockBefore = 0,
            StockAfter = item.StockQty,
            UnitPriceLkr = item.UnitPriceLkr,
            TotalPriceLkr = item.StockQty * item.UnitPriceLkr,
            ExpiryDate = expiryLabel,
            ZoneCode = zone.Code,
            LocationSummary = $"{zone.Code} · {item.Bin}",
            Actor = scanActorName,
            Notes = $"Initial scan intake ({item.StockQty} units @ LKR {item.UnitPriceLkr:N0}).",
            BrandName = request.BrandName?.Trim() ?? string.Empty,
            Manufacturer = string.IsNullOrWhiteSpace(request.Manufacturer) ? item.Supplier : request.Manufacturer.Trim(),
            NetWeight = request.NetWeight?.Trim() ?? string.Empty,
            Variant = request.Variant?.Trim() ?? string.Empty,
            CountryOfRegistration = request.CountryOfRegistration?.Trim() ?? string.Empty,
            Department = request.Department?.Trim() ?? string.Empty,
            BatchNumber = item.BatchNumber,
            RecordedAtUtc = nowUtc,
        });
        db.WarehouseAuditLogs.Add(new WarehouseAuditLog
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            Type = "Scan Add",
            Reference = item.Sku,
            Detail = $"Scanned barcode {item.Barcode} and added {item.Name} ({item.StockQty} units) to inventory.",
            Actor = actorUsername,
            Location = $"{zone.Code} · {item.Bin}",
            CreatedAtUtc = nowUtc,
        });

        await db.SaveChangesAsync(ct);

        return ToStockDto(item, zone);
    }

    internal Task EnsureStockEntrySchemaAsync(CancellationToken ct) =>
        db.Database.IsNpgsql()
            ? WarehouseStockEntrySchema.EnsureTableAsync(db, ct)
            : Task.CompletedTask;

    public async Task<WarehouseOverviewDto> InitializeZoneCatalogAsync(
        string actorUsername, CancellationToken ct)
    {
        var baselineZones = CreateBaselineZones();
        var existingZones = await db.WarehouseZones
            .Where(z => z.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct);

        var zoneByCode = existingZones.ToDictionary(z => z.Code, StringComparer.OrdinalIgnoreCase);
        var addedZones = 0;
        foreach (var candidate in baselineZones)
        {
            if (!zoneByCode.ContainsKey(candidate.Code))
            {
                db.WarehouseZones.Add(candidate);
                zoneByCode[candidate.Code] = candidate;
                addedZones++;
            }
            else if (zoneByCode[candidate.Code].OccupiedPallets == 0)
            {
                zoneByCode[candidate.Code].OccupiedPallets = candidate.OccupiedPallets;
                zoneByCode[candidate.Code].Status = candidate.Status;
                zoneByCode[candidate.Code].Version++;
            }
        }

        var existingShelves = await db.WarehouseShelfLocations
            .Where(s => s.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct);
        var shelfByCode = existingShelves.ToDictionary(s => s.LocationCode, StringComparer.OrdinalIgnoreCase);
        var addedShelves = 0;
        foreach (var shelf in CreateBaselineShelves(zoneByCode))
        {
            if (!shelfByCode.ContainsKey(shelf.LocationCode))
            {
                db.WarehouseShelfLocations.Add(shelf);
                shelfByCode[shelf.LocationCode] = shelf;
                addedShelves++;
            }
        }

        var existingSkus = (await db.WarehouseStockItems
            .Where(i => i.WarehouseCode == DefaultWarehouseCode)
            .Select(i => i.NormalizedSku)
            .ToListAsync(ct))
            .ToHashSet(StringComparer.OrdinalIgnoreCase);
        var addedItems = 0;
        foreach (var item in CreateBaselineStockItems(zoneByCode, shelfByCode))
        {
            if (!existingSkus.Contains(item.NormalizedSku))
            {
                db.WarehouseStockItems.Add(item);
                existingSkus.Add(item.NormalizedSku);
                addedItems++;
            }
        }

        if (addedZones > 0 || addedShelves > 0 || addedItems > 0)
        {
            db.WarehouseAuditLogs.Add(new WarehouseAuditLog
            {
                Id = Guid.NewGuid(),
                WarehouseCode = DefaultWarehouseCode,
                Type = "Location",
                Reference = "WH-CATALOG-INIT",
                Detail = $"Initialized {addedShelves} shelf locations and {addedItems} products across Zones A–J.",
                Actor = actorUsername,
                Location = "Central Warehouse (WH_001)",
                CreatedAtUtc = DateTimeOffset.UtcNow,
            });
            await db.SaveChangesAsync(ct);
        }

        return await GetOverviewAsync(ct);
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
        Shelf("A-R02-S04", zones["ZONE-A"], "02", "04", "Bin A04", "Occupied", "Kapila Gamage"),
        Shelf("A-R03-S02", zones["ZONE-A"], "03", "02", "Bin A03", "Available", "Nuwan Kumara"),
        Shelf("B-R01-S02", zones["ZONE-B"], "01", "02", "Bin B04", "Occupied", "Samantha Fernando"),
        Shelf("B-R01-S05", zones["ZONE-B"], "01", "05", "Bin B06", "Occupied", "Nimal Perera"),
        Shelf("B-R02-S04", zones["ZONE-B"], "02", "04", "Bin B05", "Available", "Nimal Perera"),
        Shelf("C-R01-S05", zones["ZONE-C"], "01", "05", "Bin C05", "Occupied", "Dileep Madushan"),
        Shelf("C-R02-S03", zones["ZONE-C"], "02", "03", "Bin C03", "Occupied", "Roshan Silva"),
        Shelf("C-R04-S02", zones["ZONE-C"], "04", "02", "Bin C02", "Occupied", "Roshan Silva"),
        Shelf("C-R05-S08", zones["ZONE-C"], "05", "08", "Bin C08", "Occupied", "Dileep Madushan"),
        Shelf("C-R06-S01", zones["ZONE-C"], "06", "01", "Bin C09", "Occupied", "Roshan Silva"),
        Shelf("C-R07-S11", zones["ZONE-C"], "07", "11", "Bin C11", "Available", "Dileep Madushan"),
        Shelf("D-R02-S01", zones["ZONE-D"], "02", "01", "Bin D01", "Occupied", "Kapila Gamage"),
        Shelf("D-R03-S02", zones["ZONE-D"], "03", "02", "Bin D02", "Occupied", "Kapila Gamage"),
        Shelf("D-R03-S04", zones["ZONE-D"], "03", "04", "Bin D04", "Occupied", "Nuwan Kumara"),
        Shelf("D-R04-S03", zones["ZONE-D"], "04", "03", "Bin D03", "Available", "Kapila Gamage"),
        Shelf("E-R01-S02", zones["ZONE-E"], "01", "02", "Bin E02", "Occupied", "Sunil Fernando"),
        Shelf("E-R02-S01", zones["ZONE-E"], "02", "01", "Bin E03", "Occupied", "Sunil Fernando"),
        Shelf("E-R02-S04", zones["ZONE-E"], "02", "04", "Bin E04", "Available", "Sunil Fernando"),
        Shelf("F-R01-S01", zones["ZONE-F"], "01", "01", "Bin F01", "Occupied", "Mahesh Bandara"),
        Shelf("F-R01-S03", zones["ZONE-F"], "01", "03", "Bin F02", "Occupied", "Mahesh Bandara"),
        Shelf("F-R02-S02", zones["ZONE-F"], "02", "02", "Bin F03", "Available", "Mahesh Bandara"),
        Shelf("G-R03-S01", zones["ZONE-G"], "03", "01", "Bin G01", "Occupied", "Pradeep Ratnayake"),
        Shelf("G-R03-S04", zones["ZONE-G"], "03", "04", "Bin G02", "Occupied", "Pradeep Ratnayake"),
        Shelf("G-R04-S01", zones["ZONE-G"], "04", "01", "Bin G03", "Available", "Pradeep Ratnayake"),
        Shelf("H-R01-S04", zones["ZONE-H"], "01", "04", "Bin H04", "Occupied", "Anura Kumara"),
        Shelf("H-R02-S02", zones["ZONE-H"], "02", "02", "Bin H05", "Occupied", "Anura Kumara"),
        Shelf("H-R02-S05", zones["ZONE-H"], "02", "05", "Bin H06", "Available", "Anura Kumara"),
        Shelf("I-R04-S02", zones["ZONE-I"], "04", "02", "Bin I02", "Occupied", "Kasun Thilakarathne"),
        Shelf("I-R04-S05", zones["ZONE-I"], "04", "05", "Bin I03", "Occupied", "Kasun Thilakarathne"),
        Shelf("I-R05-S01", zones["ZONE-I"], "05", "01", "Bin I04", "Available", "Kasun Thilakarathne"),
        Shelf("J-R01-S01", zones["ZONE-J"], "01", "01", "Bin J01", "Occupied", "Chaminda Perera"),
        Shelf("J-R01-S04", zones["ZONE-J"], "01", "04", "Bin J02", "Occupied", "Nalin Disanayake"),
        Shelf("J-R02-S01", zones["ZONE-J"], "02", "01", "Bin J03", "Available", "Chaminda Perera"),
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
        Dictionary<string, WarehouseShelfLocation> shelves)
    {
        var items = new List<WarehouseStockItem>
        {
            Item("SKU-APP", "4790123456902", "Crisp Royal Gala Apples (Box 5kg)", "Fruits & Vegetables", "Lanka Agro Fresh", zones["ZONE-A"], shelves["A-R01-S03"], "Cooler A2", "Bin A01", 45, 25, "AP-102", "2026-11-26", 3200m, "Stored"),
            Item("SKU-CAR", "4790123456901", "Fresh Organic Carrots 1kg", "Fruits & Vegetables", "Highland Farms", zones["ZONE-A"], shelves["A-R02-S01"], "Rack 02", "Bin A02", 120, 40, "FV-1811", "2026-12-05", 380m, "Stored"),
            Item("SKU-TOM", "4790123456908", "Upcountry Red Tomatoes 1kg", "Fruits & Vegetables", "Highland Farms", zones["ZONE-A"], shelves["A-R02-S04"], "Rack 02", "Bin A04", 85, 35, "FV-1912", "2026-12-04", 420m, "Stored"),
            Item("SKU-CHK", "4790123456903", "Freezer Fresh Whole Chicken 1kg", "Meat & Seafood", "Bairaha Farms", zones["ZONE-B"], shelves["B-R01-S02"], "Chiller B1", "Bin B04", 65, 40, "CH-331", "2026-11-29", 1150m, "Stored"),
            Item("SKU-PRW", "4790123456909", "Fresh Jumbo Prawns 500g", "Meat & Seafood", "Taprobane Seafood", zones["ZONE-B"], shelves["B-R01-S05"], "Chiller B1", "Bin B06", 40, 20, "PR-205", "2026-12-01", 1950m, "Stored"),
            Item("SKU-R25", "4790123456796", "Keeri Samba Rice 5kg", "Grocery & Dry Products", "Lanka Foods", zones["ZONE-C"], shelves["C-R04-S02"], "Rack 04", "Bin C02", 280, 100, "R-2810", "2027-02-28", 1450m, "Stored"),
            Item("SKU-SUG", "4790123456864", "White Sugar 1kg Pack", "Grocery & Dry Products", "Lanka Sugar", zones["ZONE-C"], shelves["C-R01-S05"], "Rack 01", "Bin C05", 180, 50, "SU-119", "2027-08-15", 280m, "Stored"),
            Item("SKU-FLR", "4790123456857", "Prima Superior Wheat Flour 1kg", "Grocery & Dry Products", "Prima Ceylon", zones["ZONE-C"], shelves["C-R05-S08"], "Rack 05", "Bin C08", 110, 50, "FL-402", "2026-12-10", 230m, "Stored"),
            Item("SKU-OIL", "4790123456840", "Fortune Cooking Oil 1L Bottle", "Grocery & Dry Products", "Ceylon Foods", zones["ZONE-C"], shelves["C-R02-S03"], "Rack 02", "Bin C03", 145, 50, "OL-512", "2027-05-18", 890m, "Stored"),
            Item("SKU-DHL", "4790123456910", "Red Split Dhal (Mysore) 1kg", "Grocery & Dry Products", "Lanka Foods", zones["ZONE-C"], shelves["C-R06-S01"], "Rack 06", "Bin C09", 195, 60, "DH-310", "2027-07-22", 390m, "Stored"),
            Item("SKU-BCT", "4790123456771", "Maliban Chocolate Cream Biscuit", "Grocery & Dry Products", "Maliban Biscuits", zones["ZONE-C"], shelves["C-R07-S11"], "Rack 07", "Bin C11", 0, 40, "MC-771", "2027-04-10", 180m, "Awaiting Putaway"),
            Item("SKU-M01", "4790123456789", "Rich Life Fresh Milk 1L", "Dairy & Chilled Products", "Lanka Dairy Co.", zones["ZONE-D"], shelves["D-R02-S01"], "Rack 02", "Bin D01", 96, 60, "M-2710", "2026-11-28", 390m, "Needs Relocation"),
            Item("SKU-BTR", "4790123456911", "Highland Salted Butter 200g", "Dairy & Chilled Products", "Milco Lanka", zones["ZONE-D"], shelves["D-R03-S02"], "Rack 03", "Bin D02", 75, 30, "BT-412", "2027-01-20", 850m, "Stored"),
            Item("SKU-YGT", "4790123456912", "Kotmale Set Yoghurt 80ml (8-pack)", "Dairy & Chilled Products", "Kotmale Holdings", zones["ZONE-D"], shelves["D-R03-S04"], "Rack 03", "Bin D04", 60, 25, "YG-114", "2026-12-09", 560m, "Stored"),
            Item("SKU-EGG", "4790123456819", "Fresh Farm Brown Eggs (10-pack)", "Dairy & Chilled Products", "Farm Fresh", zones["ZONE-D"], shelves["D-R04-S03"], "Rack 04", "Bin D03", 0, 30, "EG-081", "2026-11-25", 480m, "Awaiting Putaway"),
            Item("SKU-FSH", "4790123456904", "Ocean Fresh Sailfish Slices 500g", "Frozen Products", "CoolChain Lanka", zones["ZONE-E"], shelves["E-R01-S02"], "Freezer E1", "Bin E02", 48, 30, "SF-204", "2027-01-14", 1400m, "Stored"),
            Item("SKU-ICE", "4790123456913", "Elephant House Vanilla Ice Cream 1L", "Frozen Products", "Ceylon Cold Stores", zones["ZONE-E"], shelves["E-R02-S01"], "Freezer E2", "Bin E03", 64, 25, "IC-801", "2027-06-15", 980m, "Stored"),
            Item("SKU-BRD", "4790123456905", "Whole Wheat Sandwich Bread 450g", "Bakery & Prepared Food", "Ceylon Bakery Co.", zones["ZONE-F"], shelves["F-R01-S01"], "Rack 01", "Bin F01", 55, 25, "BK-2811", "2026-12-03", 320m, "Stored"),
            Item("SKU-CRS", "4790123456914", "Butter Croissant (4-pack)", "Bakery & Prepared Food", "Ceylon Bakery Co.", zones["ZONE-F"], shelves["F-R01-S03"], "Rack 01", "Bin F02", 38, 20, "CR-1102", "2026-12-02", 640m, "Stored"),
            Item("SKU-TEA", "4790123456833", "Zesta Premium BOPF Tea 200g", "Beverages", "Hill Country Tea", zones["ZONE-G"], shelves["G-R03-S01"], "Rack 03", "Bin G01", 94, 40, "T-992", "2027-10-12", 460m, "Stored"),
            Item("SKU-CSD", "4790123456915", "Elephant House Cream Soda 1.5L", "Beverages", "Ceylon Cold Stores", zones["ZONE-G"], shelves["G-R03-S04"], "Rack 03", "Bin G02", 140, 45, "CS-502", "2027-05-10", 420m, "Stored"),
            Item("SKU-TPT", "4790123456916", "Signal Herbal Toothpaste 160g", "Personal Care & Health", "Unilever Lanka", zones["ZONE-H"], shelves["H-R01-S04"], "Rack 01", "Bin H04", 150, 50, "TP-712", "2028-02-15", 340m, "Stored"),
            Item("SKU-SHP", "4790123456906", "Kumarika Herbal Shampoo 200ml", "Personal Care & Health", "Hemas Consumer", zones["ZONE-H"], shelves["H-R02-S02"], "Rack 02", "Bin H05", 88, 35, "SH-308", "2028-01-20", 690m, "Stored"),
            Item("SKU-DET", "4790123456882", "Sunlight Detergent Powder 1kg", "Household Products", "Unilever Lanka", zones["ZONE-I"], shelves["I-R04-S02"], "Rack 04", "Bin I02", 210, 80, "DT-882", "2028-01-01", 420m, "Stored"),
            Item("SKU-VIM", "4790123456917", "Vim Dishwash Liquid 500ml", "Household Products", "Unilever Lanka", zones["ZONE-I"], shelves["I-R04-S05"], "Rack 04", "Bin I03", 130, 50, "VM-204", "2028-03-10", 510m, "Stored"),
            Item("SKU-CRT", "4790123456907", "Heavy-Duty Storage Crate 20L", "Other Products", "Industrial Packs PLC", zones["ZONE-J"], shelves["J-R01-S01"], "Rack 01", "Bin J01", 42, 15, "CR-0509", "2030-12-31", 1200m, "Stored"),
            Item("SKU-FOL", "4790123456918", "Kitchen Aluminum Foil Roll 15m", "Other Products", "Lanka Packaging", zones["ZONE-J"], shelves["J-R01-S04"], "Rack 01", "Bin J02", 90, 30, "AF-418", "2029-12-31", 480m, "Stored"),
        };

        var baselineAnchor = new DateTimeOffset(2026, 12, 20, 8, 0, 0, TimeSpan.Zero);
        for (var idx = 0; idx < items.Count; idx++)
        {
            items[idx].UpdatedAtUtc = baselineAnchor.AddMinutes(-idx);
        }

        return items;
    }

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

    private async Task<Dictionary<Guid, string>> EnsureAndResolveAuditCodesAsync(CancellationToken ct)
    {
        if (db.Database.IsNpgsql())
            await WarehouseAuditCodeSchema.EnsureTableAsync(db, ct);

        var existing = await db.WarehouseAuditCodes
            .AsNoTracking()
            .Where(c => c.WarehouseCode == DefaultWarehouseCode)
            .ToDictionaryAsync(c => c.Id, c => c.EventCode, ct);

        var allLogs = (await db.WarehouseAuditLogs
            .AsNoTracking()
            .Where(l => l.WarehouseCode == DefaultWarehouseCode)
            .Select(l => new { l.Id, l.Type, l.CreatedAtUtc })
            .ToListAsync(ct))
            .OrderBy(l => l.CreatedAtUtc)
            .ThenBy(l => l.Id)
            .ToList();

        var missing = allLogs.Where(l => !existing.ContainsKey(l.Id)).ToList();
        if (missing.Count > 0)
        {
            var movList = existing.Values.Where(v => v.StartsWith("MOV-", StringComparison.OrdinalIgnoreCase)).ToList();
            var locList = existing.Values.Where(v => v.StartsWith("LOC-", StringComparison.OrdinalIgnoreCase)).ToList();
            var toAdd = new List<WarehouseAuditCodeRecord>(missing.Count);

            foreach (var log in missing)
            {
                var isLocation = string.Equals(log.Type, "Relocation", StringComparison.OrdinalIgnoreCase);
                var code = isLocation
                    ? WarehouseShortCodeUtility.NextSequentialCode("LOC-", locList, 1, 3)
                    : WarehouseShortCodeUtility.NextSequentialCode("MOV-", movList, 1, 3);
                if (isLocation) locList.Add(code);
                else movList.Add(code);

                existing[log.Id] = code;
                toAdd.Add(new WarehouseAuditCodeRecord
                {
                    Id = log.Id,
                    WarehouseCode = DefaultWarehouseCode,
                    EventCode = code,
                });
            }

            db.WarehouseAuditCodes.AddRange(toAdd);
            await db.SaveChangesAsync(ct);
        }

        return existing;
    }

    private async Task<Dictionary<string, string>> ResolveActorDisplayNamesAsync(
        IEnumerable<string> usernames, CancellationToken ct)
    {
        var distinctLower = usernames
            .Where(u => !string.IsNullOrWhiteSpace(u))
            .Select(u => u.Trim().ToLowerInvariant())
            .Distinct()
            .ToList();
        var map = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        if (distinctLower.Count == 0) return map;

        var profiles = await db.WarehouseUserProfiles
            .AsNoTracking()
            .Where(p => distinctLower.Contains(p.Username.ToLower()))
            .Select(p => new { p.Username, p.DisplayName, p.FirstName, p.LastName })
            .ToListAsync(ct);
        foreach (var p in profiles)
        {
            var full = !string.IsNullOrWhiteSpace(p.DisplayName)
                ? p.DisplayName.Trim()
                : $"{p.FirstName} {p.LastName}".Trim();
            if (!string.IsNullOrWhiteSpace(full)) map[p.Username] = full;
        }

        var users = await db.Users
            .AsNoTracking()
            .Where(u => u.UserName != null && distinctLower.Contains(u.UserName.ToLower()))
            .Select(u => new { u.UserName, u.FullName })
            .ToListAsync(ct);
        foreach (var u in users)
        {
            if (u.UserName is not null && !map.ContainsKey(u.UserName) && !string.IsNullOrWhiteSpace(u.FullName))
                map[u.UserName] = u.FullName.Trim();
        }

        var staffRows = await db.WarehouseStaffMembers
            .AsNoTracking()
            .Where(s => s.Username != "" && distinctLower.Contains(s.Username.ToLower()))
            .Select(s => new { s.Username, s.Name })
            .ToListAsync(ct);
        foreach (var s in staffRows)
        {
            if (!string.IsNullOrWhiteSpace(s.Username) && !map.ContainsKey(s.Username) && !string.IsNullOrWhiteSpace(s.Name))
                map[s.Username] = s.Name.Trim();
        }

        return map;
    }
}
