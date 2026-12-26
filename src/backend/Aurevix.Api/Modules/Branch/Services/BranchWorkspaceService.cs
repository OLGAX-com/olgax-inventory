using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Branch;

/// <summary>Finds the branch of the signed-in user and loads everything the branch screens show.</summary>
public sealed class BranchWorkspaceService(ApplicationDbContext db)
{
    /// <summary>A disabled account or an inactive branch has no membership, so every request is refused.</summary>
    public IQueryable<BranchMember> Membership(string actorId) =>
        db.BranchMembers.Where(x =>
            x.UserId == actorId && x.User.IsActive && x.Location.Type == "Branch" && x.Location.Status == "Active"
        );

    public IQueryable<BranchMember> ActiveMembers(Guid branch, bool staffOnly = false) =>
        db.BranchMembers.Where(x =>
            x.LocationId == branch
            && x.User.IsActive
            && db.UserRoles.Any(r =>
                r.UserId == x.UserId
                && db.Roles.Any(role =>
                    role.Id == r.RoleId
                    && (role.Name == SystemRoles.BranchStaff || (!staffOnly && role.Name == SystemRoles.BranchManager))
                )
            )
        );

    /// <summary>Returns null when the user has no active branch.</summary>
    public async Task<object?> FindAsync(string actorId, bool manager, CancellationToken ct)
    {
        var member = await Membership(actorId)
            .Select(x => new
            {
                x.LocationId,
                x.Location.Name,
                x.Location.Code,
                x.Location.Address,
                x.User.FullName,
                x.Theme,
                x.NotificationsReadUtc,
            })
            .SingleOrDefaultAsync(ct);
        if (member == null)
            return null;

        var location = member.LocationId;
        var stocks = await db
            .BranchStocks.Where(s => s.LocationId == location)
            .Select(s => new
            {
                skuId = s.ProductSkuId,
                s.Quantity,
                s.Threshold,
                s.Version,
            })
            .ToListAsync(ct);
        var catalog = await (
            from sku in db.ProductSkus
            join product in db.Products on sku.ProductId equals product.Id
            join variant in db.ProductVariants on sku.VariantId equals (Guid?)variant.Id into variants
            from variant in variants.DefaultIfEmpty()
            where
                product.Status == "Active"
                || db.BranchStocks.Any(s => s.LocationId == location && s.ProductSkuId == sku.Id)
            orderby product.Name, sku.Sku
            select new
            {
                sku.Id,
                sku.Sku,
                product.Name,
                product.Status,
                category = product.Category.Name,
                barcode = variant == null ? null : variant.Barcode,
            }
        ).ToListAsync(ct);
        var members = await ActiveMembers(location)
            .Select(x => new
            {
                id = x.UserId,
                name = x.User.FullName ?? x.User.UserName,
                username = x.User.UserName,
                roles = db
                    .UserRoles.Where(r => r.UserId == x.UserId)
                    .Join(db.Roles, r => r.RoleId, r => r.Id, (r, role) => role.Name)
                    .ToArray(),
            })
            .ToListAsync(ct);
        var entries = await db
            .BranchEntries.AsNoTracking()
            .Where(x =>
                x.LocationId == location
                && (
                    x.Kind == BranchEntryRules.Message
                        ? x.ActorId == actorId || x.RecipientId == actorId
                        : manager || x.ActorId == actorId || x.RecipientId == actorId
                )
            )
            .OrderByDescending(x => x.CreatedUtc)
            .ToListAsync(ct);
        var warehouses = manager
            ? await db
                .Locations.Where(x => x.Type == "Warehouse" && x.Status == "Active")
                .OrderBy(x => x.Name)
                .Select(x => new { x.Id, x.Name, x.Code })
                .ToListAsync(ct)
            : [];
        var warehouseCatalog = new List<object>();
        if (manager && warehouses.Count > 0)
        {
            var warehouseCodes = warehouses.Select(w => w.Code).ToArray();
            var stockItems = await db
                .WarehouseStockItems.AsNoTracking()
                .Where(s => warehouseCodes.Contains(s.WarehouseCode) && !s.IsQuarantined)
                .OrderBy(s => s.Name)
                .ThenBy(s => s.Sku)
                .ToListAsync(ct);
            var activeProductSkus = await (
                from sku in db.ProductSkus.AsNoTracking()
                join product in db.Products.AsNoTracking() on sku.ProductId equals product.Id
                where product.Status == "Active"
                select new { sku.Id, sku.NormalizedSku }
            ).ToListAsync(ct);
            var skuByNormalized = activeProductSkus
                .GroupBy(s => s.NormalizedSku, StringComparer.OrdinalIgnoreCase)
                .ToDictionary(g => g.Key, g => g.First().Id, StringComparer.OrdinalIgnoreCase);

            foreach (var wh in warehouses)
            {
                foreach (var stock in stockItems.Where(s => s.WarehouseCode == wh.Code))
                {
                    Guid? matchedSkuId = stock.MasterProductSkuId;
                    if (
                        matchedSkuId is null
                        && !string.IsNullOrWhiteSpace(stock.NormalizedSku)
                        && skuByNormalized.TryGetValue(stock.NormalizedSku, out var foundSkuId)
                    )
                        matchedSkuId = foundSkuId;

                    warehouseCatalog.Add(
                        new
                        {
                            warehouseId = wh.Id,
                            skuId = matchedSkuId,
                            sku = stock.Sku,
                            name = stock.Name,
                            category = stock.Category,
                            stockQty = stock.StockQty,
                            status = "Active",
                        }
                    );
                }
            }
        }
        return new
        {
            member,
            stocks,
            catalog,
            members,
            entries,
            warehouses = warehouses.Select(w => new { w.Id, w.Name }),
            warehouseCatalog,
        };
    }
}
