using System.Globalization;
using Aurevix.Api.Modules.Warehouse.Contracts;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse;

public sealed partial class WarehouseWorkspaceService
{
    /// <summary>
    /// Changes the quantity, the shelf or the storage status of one product. Staff can only move stock to a
    /// recorded shelf. A manager can also use a free bin name and can put stock in quarantine.
    /// </summary>
    public async Task<WarehouseStockItemDto> UpdateStockAsync(
        string sku,
        UpdateWarehouseStockRequest request,
        string actorUsername,
        CancellationToken ct,
        bool staffOperation = false
    )
    {
        var normalizedSku = sku.Trim().ToUpperInvariant();
        var item = await db
            .WarehouseStockItems.Include(i => i.Zone)
            .Include(i => i.ShelfLocation)
            .SingleOrDefaultAsync(i => i.WarehouseCode == DefaultWarehouseCode && i.NormalizedSku == normalizedSku, ct)
            ?? throw new WarehouseNotFoundException($"Warehouse SKU '{sku}' was not found.");
        if (request.Version.HasValue && item.Version != request.Version.Value)
            throw new WarehouseConflictException(
                $"Stock record for '{sku}' changed in another session. Reload and retry."
            );
        if (staffOperation)
            RequireStaffMayChange(item, request);

        var previousQty = item.StockQty;
        var previousBin = item.Bin;
        if (!string.IsNullOrWhiteSpace(request.ZoneCode))
        {
            item.Zone = await FindZoneAsync(request.ZoneCode, ct);
            item.ZoneId = item.Zone.Id;
        }
        if (!string.IsNullOrWhiteSpace(request.Rack))
            item.Rack = request.Rack.Trim();
        if (!string.IsNullOrWhiteSpace(request.Bin))
            await MoveToBinAsync(item, request.Bin.Trim(), request.StockQty, staffOperation, ct);
        else if (item.ShelfLocation is not null)
        {
            if (item.ShelfLocation.Status != WarehouseShelfRules.Unavailable)
                item.ShelfLocation.Status = await ShelfStatusAsync(item, item.ShelfLocation, request.StockQty, ct);
            item.ShelfLocation.Version++;
        }

        if (request.IsQuarantined.HasValue)
            item.IsQuarantined = request.IsQuarantined.Value;
        item.StaffStorageStatus = NextStorageStatus(item, request);
        item.StockQty = request.StockQty;
        item.UpdatedAtUtc = DateTimeOffset.UtcNow;
        item.Version++;

        AddAudit(
            previousBin != item.Bin ? "Relocation" : "Receipt",
            item.Sku,
            string.IsNullOrWhiteSpace(request.Reason)
                ? $"Updated {item.Sku} stock from {previousQty} to {item.StockQty} units (bin: {previousBin} -> {item.Bin})."
                : $"{request.Reason.Trim()} ({item.Sku}: {previousQty} -> {item.StockQty} units, bin {item.Bin}).",
            actorUsername,
            $"{item.Zone.Code} · {item.Bin}"
        );
        await db.SaveChangesAsync(ct);
        return ToStockDto(item, item.Zone);
    }

    private static void RequireStaffMayChange(WarehouseStockItem item, UpdateWarehouseStockRequest request)
    {
        if (
            request.IsQuarantined.HasValue
            || item.IsQuarantined
            || item.StaffStorageStatus == "Quarantined"
            || request.StaffStorageStatus is not (null or "Stored")
        )
            throw new WarehouseValidationException("stock", "Handling quarantined stock requires manager review.");
        if (
            string.IsNullOrWhiteSpace(request.Bin)
            && (!string.IsNullOrWhiteSpace(request.ZoneCode) || !string.IsNullOrWhiteSpace(request.Rack))
        )
            throw new WarehouseValidationException("bin", "Select a recorded shelf to relocate stock.");
    }

    private async Task MoveToBinAsync(
        WarehouseStockItem item,
        string bin,
        int quantity,
        bool staffOperation,
        CancellationToken ct
    )
    {
        var previousShelf = item.ShelfLocation;
        item.Bin = bin;
        var matches = await db
            .WarehouseShelfLocations.Where(s =>
                s.WarehouseCode == DefaultWarehouseCode
                && s.ZoneId == item.ZoneId
                && (s.Bin == bin || s.LocationCode == bin.ToUpperInvariant())
            )
            .Take(2)
            .ToListAsync(ct);
        if (matches.Count > 1 || (staffOperation && matches.Count == 0))
            throw new WarehouseValidationException("bin", "Choose an unambiguous shelf in the selected zone.");
        var shelf = matches.SingleOrDefault();
        if (shelf is null)
            return;
        if (staffOperation && shelf.Status == WarehouseShelfRules.Unavailable)
            throw new WarehouseValidationException("bin", "This location is unavailable.");

        if (
            previousShelf is not null
            && previousShelf.Id != shelf.Id
            && !await HoldsOtherStockAsync(previousShelf.Id, item.Id, ct)
        )
        {
            previousShelf.Status = WarehouseShelfRules.Available;
            previousShelf.Version++;
        }
        item.Rack = shelf.Rack;
        item.Bin = shelf.Bin;
        item.ShelfLocationId = shelf.Id;
        item.ShelfLocation = shelf;
        shelf.Status = await ShelfStatusAsync(item, shelf, quantity, ct);
        shelf.Version++;
    }

    private async Task<string> ShelfStatusAsync(
        WarehouseStockItem item,
        WarehouseShelfLocation shelf,
        int quantity,
        CancellationToken ct
    ) =>
        quantity > 0 || await HoldsOtherStockAsync(shelf.Id, item.Id, ct)
            ? WarehouseShelfRules.Occupied
            : WarehouseShelfRules.Available;

    private Task<bool> HoldsOtherStockAsync(Guid shelfId, Guid itemId, CancellationToken ct) =>
        db.WarehouseStockItems.AnyAsync(i => i.Id != itemId && i.ShelfLocationId == shelfId && i.StockQty > 0, ct);

    private static string NextStorageStatus(WarehouseStockItem item, UpdateWarehouseStockRequest request)
    {
        if (!string.IsNullOrWhiteSpace(request.StaffStorageStatus))
        {
            var status = request.StaffStorageStatus.Trim();
            return AllowedStaffStorageStatuses.Contains(status)
                ? status
                : throw new WarehouseValidationException(
                    nameof(request.StaffStorageStatus),
                    "Invalid staff storage status."
                );
        }
        var isPutaway = !string.IsNullOrWhiteSpace(request.Bin) && item.StaffStorageStatus == "Awaiting Putaway";
        return isPutaway ? "Stored" : item.StaffStorageStatus;
    }

    public async Task<WarehouseStockItemDto> AddScannedProductAsync(
        CreateScannedStockItemRequest request,
        string actorUsername,
        CancellationToken ct
    )
    {
        var sku = request.Sku.Trim().ToUpperInvariant();
        var barcode = request.Barcode.Trim();
        var name = request.Name.Trim();

        await RequireNewProductAsync(sku, barcode, name, ct);
        var zone = await FindOrAddZoneAsync(request.ZoneCode, ct);
        var shelf = string.IsNullOrWhiteSpace(request.LocationCode)
            ? null
            : await FindShelfForNewStockAsync(request.LocationCode.Trim(), zone, ct);
        if (shelf is not null && request.StockQty > 0)
        {
            shelf.Status = WarehouseShelfRules.Occupied;
            shelf.Version++;
        }

        var item = new WarehouseStockItem
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            Sku = sku,
            NormalizedSku = sku,
            Barcode = barcode,
            Name = name,
            Category = TextOr(request.Category, zone.Category),
            Supplier = TextOr(request.Supplier, "Scanned Inbound"),
            ZoneId = zone.Id,
            ShelfLocationId = shelf?.Id,
            Rack = shelf?.Rack ?? "Receiving",
            Bin = shelf?.Bin ?? "Staging",
            StockQty = request.StockQty,
            ReorderLevel = request.ReorderLevel,
            BatchNumber = TextOr(request.BatchNumber, $"SCN-{DateTime.UtcNow:yyyyMMdd}"),
            ExpiryDate = ParseExpiry(request.ExpiryDate),
            UnitPriceLkr = request.UnitPriceLkr,
            IsQuarantined = false,
            StaffStorageStatus = shelf is not null && request.StockQty > 0 ? "Stored" : "Awaiting Putaway",
            UpdatedAtUtc = DateTimeOffset.UtcNow,
            Version = 1,
        };

        db.WarehouseStockItems.Add(item);
        AddAudit(
            "Scan Add",
            item.Sku,
            $"Scanned barcode {item.Barcode} and added {item.Name} ({item.StockQty} units) to inventory.",
            actorUsername,
            $"{zone.Code} · {item.Bin}"
        );

        await db.SaveChangesAsync(ct);

        return ToStockDto(item, zone);
    }

    private async Task RequireNewProductAsync(string sku, string barcode, string name, CancellationToken ct)
    {
        if (sku.Length == 0)
            throw new WarehouseValidationException("Sku", "SKU is required.");
        if (barcode.Length == 0)
            throw new WarehouseValidationException("Barcode", "Barcode is required.");
        if (name.Length == 0)
            throw new WarehouseValidationException("Name", "Product name is required.");

        var stock = db.WarehouseStockItems.Where(i => i.WarehouseCode == DefaultWarehouseCode);
        if (await stock.AnyAsync(i => i.NormalizedSku == sku, ct))
            throw new WarehouseConflictException($"SKU '{sku}' already exists in warehouse inventory.");
        if (await stock.AnyAsync(i => i.Barcode == barcode, ct))
            throw new WarehouseConflictException(
                $"Barcode '{barcode}' is already assigned to an existing inventory item."
            );
    }

    /// <summary>A new warehouse has no zones yet, so a scan may add one of the standard zones.</summary>
    private async Task<WarehouseZone> FindOrAddZoneAsync(string zoneCode, CancellationToken ct)
    {
        var code = NormalizeZoneLookup(zoneCode);
        var zone = await db.WarehouseZones.SingleOrDefaultAsync(
            z => z.WarehouseCode == DefaultWarehouseCode && z.NormalizedCode == code,
            ct
        );
        if (zone is not null)
            return zone;

        zone = WarehouseCatalogTemplate.CreateZones().SingleOrDefault(z => z.NormalizedCode == code)
            ?? throw UnknownZone(zoneCode);
        db.WarehouseZones.Add(zone);
        return zone;
    }

    private async Task<WarehouseShelfLocation> FindShelfForNewStockAsync(
        string location,
        WarehouseZone zone,
        CancellationToken ct
    )
    {
        var code = location.ToUpperInvariant();
        var shelf = await db.WarehouseShelfLocations.SingleOrDefaultAsync(
            s =>
                s.WarehouseCode == DefaultWarehouseCode
                && s.ZoneId == zone.Id
                && (s.NormalizedLocationCode == code || s.Bin == location),
            ct
        )
            ?? throw new WarehouseValidationException(
                "LocationCode",
                $"Storage location '{location}' was not found in {zone.Name}."
            );
        if (shelf.Status == WarehouseShelfRules.Unavailable)
            throw new WarehouseValidationException("LocationCode", "This shelf location is unavailable.");
        return shelf;
    }

    private static DateOnly? ParseExpiry(string? text)
    {
        if (string.IsNullOrWhiteSpace(text))
            return null;
        return DateOnly.TryParse(text.Trim(), CultureInfo.InvariantCulture, DateTimeStyles.None, out var expiry)
            ? expiry
            : throw new WarehouseValidationException("ExpiryDate", "Enter a valid expiry date (YYYY-MM-DD).");
    }

    private static string TextOr(string? text, string fallback) =>
        string.IsNullOrWhiteSpace(text) ? fallback : text.Trim();
}
