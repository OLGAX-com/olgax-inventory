using Aurevix.Api.Data;
using Aurevix.Api.Modules.Admin.MasterData;
using Aurevix.Api.Modules.Branch;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse;

internal sealed record ReplenishmentProduct(
    Guid WarehouseId, Guid StockItemId, Guid? SkuId, string Sku, string ProductCode, string Name,
    string Category, string Barcode, string Unit, int StockQty, string Status)
{
    public bool Matches(string query) => new[] { Name, Sku, ProductCode, Barcode }
        .Any(field => field.Contains(query, StringComparison.OrdinalIgnoreCase));
}

// The operational inventory has a fixed site key. Admin Locations have their own generated codes.
public sealed class WarehouseReplenishment(ApplicationDbContext db, IConfiguration configuration)
{
    private const string Site = WarehouseDefaults.DefaultWarehouseCode;
    internal const string Reservation = "Reservation";

    internal async Task<Location?> CentralAsync(CancellationToken ct)
    {
        var sites = await db.Locations.AsNoTracking().Where(l => l.Type == "Warehouse").ToListAsync(ct);
        var configured = configuration["Warehouse:CentralLocationCode"]?.Trim();
        static string Key(string code) => code.Replace("-", "").Replace("_", "").ToUpperInvariant();
        var matches = !string.IsNullOrEmpty(configured)
            ? sites.Where(w => w.Code.Equals(configured, StringComparison.OrdinalIgnoreCase)).ToList()
            : sites.Where(w => Key(w.Code) == Key(Site)).ToList();
        if (matches.Count == 0 && string.IsNullOrEmpty(configured))
        {
            matches = sites.Where(w => w.Name.Trim().Equals(WarehouseDefaults.FacilityName,
                StringComparison.OrdinalIgnoreCase)).ToList();
            if (matches.Count == 0 && sites.Count == 1) matches = sites;
        }
        return matches.Count == 1 && matches[0].Status == "Active" ? matches[0] : null;
    }

    internal async Task<Location?> DestinationAsync(Guid branch, string actor, CancellationToken ct)
    {
        var central = await CentralAsync(ct);
        if (central == null) return null;
        // Follow the same assignment order as the branch manager's employment profile.
        var assigned = await db.Set<BranchManagerEmployment>().Where(e => e.UserId == actor)
            .Select(e => e.WarehouseId).SingleOrDefaultAsync(ct)
            ?? await db.Locations.Where(b => b.Id == branch && b.Parent != null && b.Parent.Type == "Warehouse")
                .Select(b => b.ParentLocationId).SingleOrDefaultAsync(ct);
        return assigned == null || assigned == central.Id ? central : null;
    }

    // Serialize sequential BREQ references and concurrent reservation decisions across API processes.
    // SQLite uses an immediate write transaction. PostgreSQL releases this lock at commit/rollback.
    internal async Task LockAsync(CancellationToken ct)
    {
        if (db.Database.IsNpgsql())
            await db.Database.ExecuteSqlRawAsync("SELECT pg_advisory_xact_lock(17421, 1)", ct);
    }

    // Pre-upgrade approvals debited physical stock. Only new approvals have this immutable event.
    internal IQueryable<string> DeferredRequests => db.WarehouseAuditLogs
        .Where(a => a.WarehouseCode == Site && a.Type == Reservation).Select(a => a.Reference);

    internal async Task<List<ReplenishmentProduct>> CatalogAsync(Guid destination, CancellationToken ct,
        Guid[]? stockIds = null, string? omitReservation = null)
    {
        var stock = await db.WarehouseStockItems.AsNoTracking()
            .Where(s => s.WarehouseCode == Site && (stockIds == null || stockIds.Contains(s.Id)))
            .OrderBy(s => s.Name).ThenBy(s => s.Sku).ToListAsync(ct);
        if (stock.Count == 0) return [];
        var skus = stock.Select(s => s.Sku).ToArray();
        var reserved = await db.WarehousePickingTasks.AsNoTracking()
            .Where(t => t.WarehouseCode == Site && skus.Contains(t.Sku) &&
                t.Status != "Completed" && t.Status != "Rejected" && t.RequestCode != omitReservation &&
                DeferredRequests.Contains(t.RequestCode))
            .GroupBy(t => t.Sku).Select(g => new { Sku = g.Key, Qty = g.Sum(t => (long)t.ApprovedQty) })
            .ToDictionaryAsync(x => x.Sku, x => x.Qty, StringComparer.OrdinalIgnoreCase, ct);
        var ids = stock.Where(s => s.MasterProductSkuId.HasValue).Select(s => s.MasterProductSkuId!.Value).ToArray();
        var keys = stock.Select(s => s.NormalizedSku).ToArray();
        var registry = await db.ProductSkus.AsNoTracking()
            .Where(s => ids.Contains(s.Id) || keys.Contains(s.NormalizedSku))
            .Select(s => new { s.Id, s.ProductId, s.NormalizedSku, s.Sku, s.Product.Status,
                Unit = s.Product.BaseUnit.Name,
                Barcode = db.ProductVariants.Where(v => v.Id == s.VariantId).Select(v => v.Barcode).FirstOrDefault() })
            .ToListAsync(ct);
        var byId = registry.ToDictionary(s => s.Id);
        var byKey = registry.ToDictionary(s => s.NormalizedSku);
        var today = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(WarehouseDefaults.SriLankaUtcOffsetHours));
        return stock.Select(s =>
        {
            var master = s.MasterProductSkuId is Guid id ? byId.GetValueOrDefault(id)
                : byKey.GetValueOrDefault(s.NormalizedSku);
            var free = (int)Math.Max(0, s.StockQty - reserved.GetValueOrDefault(s.Sku));
            var status = (s.MasterProductSkuId != null && master == null) ||
                (s.MasterProductId != null && s.MasterProductId != master?.ProductId) ||
                string.IsNullOrWhiteSpace(s.Sku) || string.IsNullOrWhiteSpace(s.Name) ? "Unavailable"
                : master != null && master.Status != "Active" ? "Inactive"
                : s.IsQuarantined || s.StaffStorageStatus is not ("Stored" or "Needs Relocation") ? "Unavailable"
                : s.ExpiryDate < today ? "Expired"
                : free == 0 ? "Out of stock" : "Active";
            return new ReplenishmentProduct(destination, s.Id, master?.Id, s.Sku, master?.Sku ?? s.Sku,
                s.Name, s.Category, string.IsNullOrWhiteSpace(s.Barcode) ? master?.Barcode ?? "" : s.Barcode,
                master?.Unit ?? "Unit", status == "Active" ? free : 0, status);
        }).ToList();
    }

    // Preserve the existing branch/purchasing SKU registry for warehouse-only stock. Metadata
    // comes exclusively from the verified inventory row. Do not edit the warehouse item.
    internal async Task<Guid> RegistryIdAsync(ReplenishmentProduct stockItem, CancellationToken ct)
    {
        if (stockItem.SkuId is Guid id) return id;
        var normalizedSku = stockItem.Sku.Trim().ToUpperInvariant();
        var categoryName = string.IsNullOrWhiteSpace(stockItem.Category)
            ? "Warehouse Stock"
            : stockItem.Category.Trim();
        if (categoryName.Length > 80) categoryName = categoryName[..80];
        var categoryNorm = categoryName.ToUpperInvariant();
        var category = db.Categories.Local.FirstOrDefault(c => c.NormalizedName == categoryNorm)
            ?? await db.Categories.FirstOrDefaultAsync(
            c => c.NormalizedName == categoryNorm,
            ct
        );
        if (category == null)
        {
            var catCode = "WH-" + Guid.NewGuid().ToString("N")[..8].ToUpperInvariant();
            category = new Category
            {
                Id = Guid.NewGuid(),
                Code = catCode,
                NormalizedCode = catCode,
                Name = categoryName,
                NormalizedName = categoryNorm,
                Status = "Active",
            };
            db.Categories.Add(category);
        }

        var unit = db.Units.Local.FirstOrDefault(u => u.NormalizedName == "UNIT" || u.NormalizedCode == "UNIT")
            ?? await db.Units.FirstOrDefaultAsync(u => u.NormalizedName == "UNIT" || u.NormalizedCode == "UNIT", ct);
        if (unit == null)
        {
            unit = new Unit
            {
                Id = Guid.NewGuid(),
                Code = "UNIT",
                NormalizedCode = "UNIT",
                Name = "Unit",
                NormalizedName = "UNIT",
                Status = "Active",
            };
            db.Units.Add(unit);
        }

        var product = new Product
        {
            Id = Guid.NewGuid(),
            Name = stockItem.Name.Length > 120 ? stockItem.Name[..120] : stockItem.Name,
            CategoryId = category.Id,
            BaseUnitId = unit.Id,
            Status = "Active",
        };
        var existingSku = new ProductSku
        {
            Id = Guid.NewGuid(),
            ProductId = product.Id,
            Sku = stockItem.Sku,
            NormalizedSku = normalizedSku,
        };
        db.Products.Add(product);
        db.ProductSkus.Add(existingSku);
        return existingSku.Id;
    }
}
