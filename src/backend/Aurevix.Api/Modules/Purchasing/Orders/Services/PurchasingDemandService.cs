using Aurevix.Api.Data;
using Aurevix.Api.Modules.Warehouse;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Purchasing.Orders;

public sealed record StockPosition(
    Guid Id,
    Guid? ProductId,
    string ProductName,
    string Sku,
    Guid? WarehouseId,
    string WarehouseName,
    int PhysicalQuantity,
    int ReorderLevel,
    string Unit,
    string Status,
    DateTimeOffset UpdatedAtUtc
);

public sealed record BranchDemand(
    Guid Id,
    string Branch,
    string Warehouse,
    DateTime CreatedUtc,
    string Status,
    IReadOnlyList<BranchDemandLine> Lines
);

public sealed record BranchDemandLine(string Sku, string Product, int Quantity);

// Cross-site inventory visibility for Purchasing. Never invoke the Warehouse workspace
// initializer or expose staff comments, supplier prices, or internal storage details.
public sealed class PurchasingDemandService(ApplicationDbContext db)
{
    public async Task<StockPosition[]> StockAsync(CancellationToken ct)
    {
        var rows = await (
            from item in db.WarehouseStockItems.AsNoTracking()
            join location in db.Locations.Where(l => l.Type == "Warehouse" && l.Status == "Active")
                on item.WarehouseCode equals location.Code
                into sites
            from site in sites.DefaultIfEmpty()
            join productSku in db.ProductSkus on item.MasterProductSkuId equals productSku.Id into skus
            from sku in skus.DefaultIfEmpty()
            join product in db.Products on sku.ProductId equals product.Id into products
            from product in products.DefaultIfEmpty()
            select new
            {
                Item = item,
                SiteId = (Guid?)site.Id,
                Site = site.Name,
                ProductId = product.Status == "Active" && product.BaseUnit.Status == "Active" ? (Guid?)sku.Id : null,
                Unit = product.BaseUnit.Name,
            }
        ).ToListAsync(ct);
        return rows.Select(x => new StockPosition(
                x.Item.Id,
                x.ProductId,
                x.Item.Name,
                x.Item.Sku,
                x.SiteId,
                x.Site ?? x.Item.WarehouseCode,
                x.Item.StockQty,
                x.Item.ReorderLevel,
                x.Unit ?? "",
                WarehouseWorkspaceService.ComputeManagerStatus(x.Item),
                x.Item.UpdatedAtUtc
            ))
            .OrderBy(x => x.ProductName)
            .ThenBy(x => x.Id)
            .ToArray();
    }

    public async Task<BranchDemand[]> RequestsAsync(CancellationToken ct)
    {
        // Branch writes one row per SKU. Warehouse updates these same rows on review.
        var rows = await (
            from entry in db.BranchEntries.AsNoTracking()
            where entry.Kind == "Warehouse request" && entry.RequestGroupId != null
            join branch in db.Locations on entry.LocationId equals branch.Id
            join warehouse in db.Locations on entry.DestinationId equals warehouse.Id
            join sku in db.ProductSkus on entry.ProductSkuId equals sku.Id
            join product in db.Products on sku.ProductId equals product.Id
            where branch.Type == "Branch" && warehouse.Type == "Warehouse"
            select new
            {
                Group = entry.RequestGroupId!.Value,
                Branch = branch.Name,
                Warehouse = warehouse.Name,
                entry.CreatedUtc,
                entry.Status,
                sku.Sku,
                product.Name,
                entry.Quantity,
            }
        ).ToListAsync(ct);
        return rows.GroupBy(x => x.Group)
            .Select(group => new BranchDemand(
                group.Key,
                group.First().Branch,
                group.First().Warehouse,
                group.Min(x => x.CreatedUtc),
                string.Join(", ", group.Select(x => x.Status).Distinct().Order()),
                group.OrderBy(x => x.Sku).Select(x => new BranchDemandLine(x.Sku, x.Name, x.Quantity)).ToArray()
            ))
            .OrderByDescending(x => x.CreatedUtc)
            .ThenBy(x => x.Id)
            .ToArray();
    }
}
