using Aurevix.Api.Modules.Warehouse.Contracts;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse;

public sealed partial class WarehouseWorkspaceService
{
    public async Task<WarehouseOverviewDto> InitializeZoneCatalogAsync(string actorUsername, CancellationToken ct)
    {
        var baselineZones = WarehouseCatalogTemplate.CreateZones();
        var existingZones = await db.WarehouseZones.Where(z => z.WarehouseCode == DefaultWarehouseCode).ToListAsync(ct);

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

        var existingShelves = await db
            .WarehouseShelfLocations.Where(s => s.WarehouseCode == DefaultWarehouseCode)
            .ToListAsync(ct);
        var shelfByCode = existingShelves.ToDictionary(s => s.LocationCode, StringComparer.OrdinalIgnoreCase);
        var addedShelves = 0;
        foreach (var shelf in WarehouseCatalogTemplate.CreateShelves(zoneByCode))
        {
            if (!shelfByCode.ContainsKey(shelf.LocationCode))
            {
                db.WarehouseShelfLocations.Add(shelf);
                shelfByCode[shelf.LocationCode] = shelf;
                addedShelves++;
            }
        }

        var existingSkus = (
            await db
                .WarehouseStockItems.Where(i => i.WarehouseCode == DefaultWarehouseCode)
                .Select(i => i.NormalizedSku)
                .ToListAsync(ct)
        ).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var addedItems = 0;
        foreach (var item in WarehouseCatalogTemplate.CreateStockItems(zoneByCode, shelfByCode))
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
            AddAudit(
                "Location",
                "WH-CATALOG-INIT",
                $"Initialized {addedShelves} shelf locations and {addedItems} products across Zones A–J.",
                actorUsername,
                "Central Warehouse (WH_001)"
            );
            await db.SaveChangesAsync(ct);
        }

        return await GetOverviewAsync(ct);
    }

    public async Task<IReadOnlyList<WarehouseZoneDto>> InitializeStandardZonesAsync(
        string actorUsername,
        CancellationToken ct
    )
    {
        var existingCodes = await db
            .WarehouseZones.Where(z => z.WarehouseCode == DefaultWarehouseCode)
            .Select(z => z.NormalizedCode)
            .ToListAsync(ct);

        var existingSet = existingCodes.ToHashSet(StringComparer.OrdinalIgnoreCase);
        var missing = WarehouseCatalogTemplate
            .CreateZones()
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
            AddAudit(
                "Location",
                "WH-ZONES-INIT",
                $"Initialized {missing.Count} storage zones (Zones A–J) in Central Warehouse.",
                actorUsername,
                "Central Warehouse (WH_001)"
            );
            await db.SaveChangesAsync(ct);
        }

        return await GetZonesAsync(ct);
    }

    public async Task EnsureBaselineSeededAsync(CancellationToken ct)
    {
        if (await db.WarehouseZones.AnyAsync(z => z.WarehouseCode == DefaultWarehouseCode, ct))
            return;

        var zones = WarehouseCatalogTemplate.CreateZones();
        db.WarehouseZones.AddRange(zones);

        var zoneByCode = zones.ToDictionary(z => z.Code);
        var shelves = WarehouseCatalogTemplate.CreateShelves(zoneByCode);
        db.WarehouseShelfLocations.AddRange(shelves);

        var shelfByCode = shelves.ToDictionary(s => s.LocationCode);
        var stockItems = WarehouseCatalogTemplate.CreateStockItems(zoneByCode, shelfByCode);
        db.WarehouseStockItems.AddRange(stockItems);

        AddAudit(
            "Receipt",
            "WH-INIT",
            $"Initialized {zones.Count} storage zones, {shelves.Count} shelf locations, and {stockItems.Count} warehouse SKUs in PostgreSQL.",
            "system",
            "Central Warehouse (WH_001)"
        );

        await db.SaveChangesAsync(ct);
    }

    public bool CanBootstrapLocally()
    {
        if (!environment.IsDevelopment())
            return false;
        if (!db.Database.IsNpgsql())
            return db.Database.ProviderName == "Microsoft.EntityFrameworkCore.Sqlite";
        var host = new Npgsql.NpgsqlConnectionStringBuilder(db.Database.GetConnectionString()).Host;
        return host is "localhost" or "127.0.0.1" or "::1";
    }
}
