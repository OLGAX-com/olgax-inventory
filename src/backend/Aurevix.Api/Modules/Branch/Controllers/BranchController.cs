using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Aurevix.Api.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Aurevix.Api.Modules.Branch;

public record StockCount(Guid SkuId, [Range(0, int.MaxValue)] int Quantity, Guid? ExpectedVersion,
    [Required, MaxLength(500)] string Reason, [Range(0, int.MaxValue)] int? Threshold);
public record EntryInput(string Kind, Guid? SkuId, int Quantity, [MaxLength(1000)] string Note, string? RecipientId, string? Priority = null);
public record ReviewInput(string Status, Guid? ExpectedVersion = null);
public record ThemeInput(string Theme);

[ApiController, Route("api/branch"), Authorize(Roles = "BranchManager,BranchStaff")]
public sealed class BranchController(ApplicationDbContext db) : ControllerBase
{
    private string? Actor => User.FindFirstValue(ClaimTypes.NameIdentifier);
    private bool Manager => User.IsInRole("BranchManager");
    private IQueryable<BranchMember> Membership => db.BranchMembers.Where(x => x.UserId == Actor &&
        x.User.IsActive && x.Location.Type == "Branch" && x.Location.Status == "Active");

    [HttpGet("workspace")]
    public async Task<IActionResult> Workspace(CancellationToken ct)
    {
        var member = await Membership.Select(x => new { x.LocationId, x.Location.Name, x.Location.Code,
            x.Location.Address, x.User.FullName, x.Theme, x.NotificationsReadUtc }).SingleOrDefaultAsync(ct);
        if (member == null) return Forbid();
        var location = member.LocationId;
        var stocks = await db.BranchStocks.Where(s => s.LocationId == location)
            .Select(s => new { skuId = s.ProductSkuId, s.Quantity, s.Threshold, s.Version }).ToListAsync(ct);
        var catalog = await (from sku in db.ProductSkus
            join product in db.Products on sku.ProductId equals product.Id
            join variant in db.ProductVariants on sku.VariantId equals (Guid?)variant.Id into variants
            from variant in variants.DefaultIfEmpty()
            where product.Status == "Active" || db.BranchStocks.Any(s => s.LocationId == location && s.ProductSkuId == sku.Id)
            orderby product.Name, sku.Sku
            select new { sku.Id, sku.Sku, product.Name, product.Status, category = product.Category.Name,
                barcode = variant == null ? null : variant.Barcode }).ToListAsync(ct);
        var members = await db.BranchMembers.Where(x => x.LocationId == location && x.User.IsActive &&
                db.UserRoles.Any(r => r.UserId == x.UserId && db.Roles.Any(role => role.Id == r.RoleId &&
                    (role.Name == "BranchManager" || role.Name == "BranchStaff"))))
            .Select(x => new { id = x.UserId, name = x.User.FullName ?? x.User.UserName, username = x.User.UserName,
                roles = db.UserRoles.Where(r => r.UserId == x.UserId).Join(db.Roles, r => r.RoleId, r => r.Id, (r, role) => role.Name).ToArray() }).ToListAsync(ct);
        var entries = await db.BranchEntries.AsNoTracking().Where(x => x.LocationId == location &&
            (x.Kind == "Message" ? x.ActorId == Actor || x.RecipientId == Actor :
             Manager || x.ActorId == Actor || x.RecipientId == Actor))
            .OrderByDescending(x => x.CreatedUtc).ToListAsync(ct);
        var warehouses = Manager ? await db.Locations.Where(x => x.Type == "Warehouse" && x.Status == "Active")
            .OrderBy(x => x.Name).Select(x => new { x.Id, x.Name, x.Code }).ToListAsync(ct) : [];
        var warehouseCatalog = new List<object>();
        if (Manager && warehouses.Count > 0)
        {
            var warehouseCodes = warehouses.Select(w => w.Code).ToArray();
            var stockItems = await db.WarehouseStockItems.AsNoTracking()
                .Where(s => warehouseCodes.Contains(s.WarehouseCode) && !s.IsQuarantined)
                .OrderBy(s => s.Name).ThenBy(s => s.Sku)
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
                    if (matchedSkuId is null && !string.IsNullOrWhiteSpace(stock.NormalizedSku) &&
                        skuByNormalized.TryGetValue(stock.NormalizedSku, out var foundSkuId))
                        matchedSkuId = foundSkuId;

                    warehouseCatalog.Add(new
                    {
                        warehouseId = wh.Id,
                        skuId = matchedSkuId,
                        sku = stock.Sku,
                        name = stock.Name,
                        category = stock.Category,
                        stockQty = stock.StockQty,
                        status = "Active",
                    });
                }
            }
        }
        return Ok(new
        {
            member,
            stocks,
            catalog,
            members,
            entries,
            warehouses = warehouses.Select(w => new { w.Id, w.Name }),
            warehouseCatalog,
        });
    }

    [HttpPut("stock")]
    public async Task<IActionResult> Count(StockCount input, CancellationToken ct)
    {
        var branch = await Membership.Select(x => (Guid?)x.LocationId).SingleOrDefaultAsync(ct);
        if (branch == null || (!Manager && input.Threshold.HasValue)) return Forbid();
        if (!await ActiveSku(input.SkuId, ct)) return BadRequest("Choose an active SKU.");
        var stock = await db.BranchStocks.FindAsync([branch.Value, input.SkuId], ct);
        if (stock?.Version != input.ExpectedVersion) return Conflict("Stock changed. Reload the count.");
        if (stock == null)
        {
            if (!Manager) return Forbid();
            stock = new() { LocationId = branch.Value, ProductSkuId = input.SkuId };
            db.BranchStocks.Add(stock);
        }
        var change = input.Quantity - stock.Quantity;
        stock.Quantity = input.Quantity;
        stock.Threshold = input.Threshold ?? stock.Threshold;
        stock.Version = Guid.NewGuid();
        db.BranchEntries.Add(NewEntry(branch.Value, "Count", "Recorded", input.Reason.Trim(), input.SkuId, change));
        return await Save(ct);
    }

    [HttpPost("entries")]
    public async Task<IActionResult> Create(EntryInput input, CancellationToken ct)
    {
        var branch = await Membership.Select(x => (Guid?)x.LocationId).SingleOrDefaultAsync(ct);
        if (branch == null) return Forbid();
        var kind = input.Kind;
        if (kind is not ("Request" or "Damage" or "Expiry" or "Near expiry" or "Task" or "Message" or "Scan"))
            return BadRequest("Unknown operation.");
        if (kind == "Request" && Manager) return BadRequest("Use a warehouse request for manager replenishment.");
        if (kind == "Task" && !Manager) return Forbid();
        if (kind is "Task" or "Message")
        {
            if (input.RecipientId == Actor || string.IsNullOrWhiteSpace(input.Note) || input.SkuId != null || input.Quantity != 0)
                return BadRequest("Choose another member and enter a message.");
            var recipient = db.BranchMembers.Where(x => x.LocationId == branch && x.UserId == input.RecipientId && x.User.IsActive);
            recipient = recipient.Where(x => db.UserRoles.Any(r => r.UserId == x.UserId &&
                db.Roles.Any(role => role.Id == r.RoleId && (role.Name == "BranchManager" || role.Name == "BranchStaff"))));
            if (kind == "Task")
                recipient = recipient.Where(x => db.UserRoles.Any(r => r.UserId == x.UserId && db.Roles.Any(role => role.Id == r.RoleId && role.Name == "BranchStaff")));
            if (!await recipient.AnyAsync(ct)) return BadRequest("Invalid recipient.");
        }
        else
        {
            if (input.RecipientId != null || input.SkuId == null || input.Quantity <= 0 || !await ActiveSku(input.SkuId.Value, ct))
                return BadRequest("Choose an active SKU and positive quantity.");
            if (kind != "Request" && !await db.BranchStocks.AnyAsync(s => s.LocationId == branch && s.ProductSkuId == input.SkuId, ct))
                return BadRequest("This SKU has no inventory at your branch.");
        }
        if (input.Priority != null && (kind != "Request" || input.Priority is not ("Low" or "Medium" or "High"))) return BadRequest("Invalid priority.");
        var status = kind switch { "Message" => "Sent", "Scan" => "Recorded", _ => "Pending" };
        var entry = NewEntry(branch.Value, kind, status, input.Note.Trim(), input.SkuId, input.Quantity);
        entry.Priority = input.Priority;
        entry.RecipientId = input.RecipientId;
        db.BranchEntries.Add(entry);
        return await Save(ct);
    }

    [HttpPatch("entries/{id:guid}")]
    public async Task<IActionResult> Review(Guid id, ReviewInput input, CancellationToken ct)
    {
        var entry = await db.BranchEntries.SingleOrDefaultAsync(e => e.Id == id && Membership.Any(m => m.LocationId == e.LocationId), ct);
        if (entry == null) return NotFound();
        if (entry.Kind == "Task")
        {
            if (entry.RecipientId != Actor) return Forbid();
            if (input.Status is not ("Completed" or "Acknowledged")) return BadRequest();
        }
        else
        {
            if (!Manager) return Forbid();
            var allowed = entry.Kind switch
            {
                "Request" => input.Status is "Approved" or "Rejected",
                "Damage" or "Expiry" => input.Status is "Resolved" or "Removed",
                "Near expiry" => input.Status == "Resolved",
                _ => false
            };
            if (!allowed) return BadRequest("Invalid decision for this record.");
        }
        if (entry.Status != "Pending" && !(entry.Kind == "Task" && entry.Status == "Acknowledged" && input.Status == "Completed")) return Conflict("This item has already been reviewed.");
        if (input.Status == "Removed")
        {
            var stock = await db.BranchStocks.FindAsync([entry.LocationId, entry.ProductSkuId], ct);
            if (stock == null || stock.Version != input.ExpectedVersion) return Conflict("Reload the current stock count.");
            if (entry.Quantity > stock.Quantity) return Conflict("Reported quantity exceeds current branch stock.");
            stock.Quantity -= entry.Quantity;
            stock.Version = Guid.NewGuid();
            db.BranchEntries.Add(NewEntry(entry.LocationId, "Count", "Recorded", $"Removal approved for {entry.Id}", entry.ProductSkuId, -entry.Quantity));
        }
        entry.Status = input.Status;
        entry.ReviewedById = Actor;
        entry.ReviewedUtc = DateTime.UtcNow;
        return await Save(ct);
    }

    public record RequestLine(Guid? SkuId, [Range(1, int.MaxValue)] int Quantity, [MaxLength(64)] string? Sku = null);
    public record WarehouseRequest(Guid DestinationId, [Required, MinLength(1), MaxLength(100)] RequestLine[] Lines);

    [HttpPost("warehouse-requests"), Authorize(Roles = "BranchManager")]
    public async Task<IActionResult> RequestWarehouse(WarehouseRequest input, CancellationToken ct)
    {
        var location = await Membership.Select(x => (Guid?)x.LocationId).SingleOrDefaultAsync(ct);
        if (location == null) return Forbid();
        var warehouse = await db.Locations.AsNoTracking()
            .SingleOrDefaultAsync(x => x.Id == input.DestinationId && x.Type == "Warehouse" && x.Status == "Active", ct);
        if (warehouse == null)
            return BadRequest("Select an active warehouse.");

        var warehouseItems = await db.WarehouseStockItems
            .Where(s => s.WarehouseCode == warehouse.Code)
            .ToListAsync(ct);
        var hasWarehouseStock = warehouseItems.Count > 0;

        var resolvedSkuIds = new List<Guid>(input.Lines.Length);
        var quantities = new List<int>(input.Lines.Length);

        foreach (var line in input.Lines)
        {
            if (line.Quantity <= 0)
                return BadRequest("Enter a positive quantity for every line.");

            Guid? skuId = line.SkuId;
            if (skuId.HasValue)
            {
                var skuEntity = await db.ProductSkus.AsNoTracking()
                    .SingleOrDefaultAsync(s => s.Id == skuId.Value && db.Products.Any(p => p.Id == s.ProductId && p.Status == "Active"), ct);
                if (skuEntity == null)
                    return BadRequest("Select distinct active SKUs.");

                if (hasWarehouseStock)
                {
                    var stocked = warehouseItems.Any(w =>
                        w.MasterProductSkuId == skuEntity.Id ||
                        string.Equals(w.NormalizedSku, skuEntity.NormalizedSku, StringComparison.OrdinalIgnoreCase));
                    if (!stocked)
                        return BadRequest($"SKU {skuEntity.Sku} is not stocked in {warehouse.Name}. Choose a product from the warehouse catalog.");
                }
                resolvedSkuIds.Add(skuEntity.Id);
            }
            else if (!string.IsNullOrWhiteSpace(line.Sku))
            {
                var normalizedSku = line.Sku.Trim().ToUpperInvariant();
                var stockItem = warehouseItems.FirstOrDefault(w =>
                    string.Equals(w.NormalizedSku, normalizedSku, StringComparison.OrdinalIgnoreCase) ||
                    string.Equals(w.Sku, line.Sku.Trim(), StringComparison.OrdinalIgnoreCase));
                if (stockItem == null)
                    return BadRequest($"SKU {line.Sku.Trim()} was not found in {warehouse.Name}.");

                var existingSku = stockItem.MasterProductSkuId.HasValue
                    ? await db.ProductSkus.SingleOrDefaultAsync(s => s.Id == stockItem.MasterProductSkuId.Value, ct)
                    : await db.ProductSkus.FirstOrDefaultAsync(s => s.NormalizedSku == normalizedSku, ct);

                if (existingSku == null)
                {
                    var categoryName = string.IsNullOrWhiteSpace(stockItem.Category) ? "Warehouse Stock" : stockItem.Category.Trim();
                    var categoryNorm = categoryName.ToUpperInvariant();
                    var category = await db.Categories.FirstOrDefaultAsync(c => c.NormalizedName == categoryNorm, ct);
                    if (category == null)
                    {
                        var catCode = "WH-" + Guid.NewGuid().ToString("N")[..8].ToUpperInvariant();
                        category = new Modules.Admin.MasterData.Category
                        {
                            Id = Guid.NewGuid(),
                            Code = catCode,
                            NormalizedCode = catCode,
                            Name = categoryName.Length > 80 ? categoryName[..80] : categoryName,
                            NormalizedName = categoryNorm.Length > 80 ? categoryNorm[..80] : categoryNorm,
                            Status = "Active",
                        };
                        db.Categories.Add(category);
                    }

                    var unit = await db.Units.FirstOrDefaultAsync(u => u.NormalizedName == "UNIT", ct);
                    if (unit == null)
                    {
                        unit = new Modules.Admin.MasterData.Unit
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

                    var product = new Modules.Admin.MasterData.Product
                    {
                        Id = Guid.NewGuid(),
                        Name = stockItem.Name.Length > 120 ? stockItem.Name[..120] : stockItem.Name,
                        CategoryId = category.Id,
                        BaseUnitId = unit.Id,
                        Status = "Active",
                    };
                    existingSku = new Modules.Admin.MasterData.ProductSku
                    {
                        Id = Guid.NewGuid(),
                        ProductId = product.Id,
                        Sku = stockItem.Sku,
                        NormalizedSku = normalizedSku,
                    };
                    db.Products.Add(product);
                    db.ProductSkus.Add(existingSku);
                }

                stockItem.MasterProductSkuId ??= existingSku.Id;
                resolvedSkuIds.Add(existingSku.Id);
            }
            else
            {
                return BadRequest("Select a valid warehouse SKU.");
            }

            quantities.Add(line.Quantity);
        }

        if (resolvedSkuIds.Distinct().Count() != resolvedSkuIds.Count)
            return BadRequest("Select distinct active SKUs.");

        var group = Guid.NewGuid();
        for (int i = 0; i < resolvedSkuIds.Count; i++)
        {
            var entry = NewEntry(location.Value, "Warehouse request", "Pending", "", resolvedSkuIds[i], quantities[i]);
            entry.RequestGroupId = group;
            entry.DestinationId = input.DestinationId;
            db.BranchEntries.Add(entry);
        }
        return await Save(ct);
    }

    public record ExportInput(string Report, string Format);
    [HttpPost("report-exports"), Authorize(Roles = "BranchManager")]
    public async Task<IActionResult> Export(ExportInput input, CancellationToken ct)
    {
        var location = await Membership.Select(x => (Guid?)x.LocationId).SingleOrDefaultAsync(ct);
        if (location == null) return Forbid();
        if (input.Report is not ("Inventory" or "Low stock" or "Movement" or "Exceptions")
            || input.Format is not ("CSV" or "Print")) return BadRequest("Unknown export format or report.");
        db.BranchEntries.Add(NewEntry(location.Value, "Report export", "Requested", $"{input.Report} · {input.Format}", null, 0));
        return await Save(ct);
    }

    [HttpPut("notifications/read")]
    public async Task<IActionResult> ReadNotifications(CancellationToken ct)
    {
        var member = await Membership.SingleOrDefaultAsync(ct);
        if (member == null) return Forbid();
        member.NotificationsReadUtc = DateTime.UtcNow;
        return await Save(ct);
    }

    [HttpPut("settings")]
    public async Task<IActionResult> Settings(ThemeInput input, CancellationToken ct)
    {
        if (input.Theme is not ("dark" or "light")) return BadRequest();
        var member = await Membership.SingleOrDefaultAsync(ct);
        if (member == null) return Forbid();
        member.Theme = input.Theme;
        return await Save(ct);
    }

    private Task<bool> ActiveSku(Guid id, CancellationToken ct) =>
        db.ProductSkus.AnyAsync(x => x.Id == id && db.Products.Any(p => p.Id == x.ProductId && p.Status == "Active"), ct);

    private BranchEntry NewEntry(Guid location, string kind, string status, string note, Guid? sku, int quantity) =>
        new() { Id = Guid.NewGuid(), ActorId = Actor!, LocationId = location, Kind = kind, Status = status,
            Note = note, ProductSkuId = sku, Quantity = quantity, CreatedUtc = DateTime.UtcNow };

    private async Task<IActionResult> Save(CancellationToken ct)
    {
        try { await db.SaveChangesAsync(ct); return NoContent(); }
        catch (DbUpdateConcurrencyException) { return Conflict("This record changed. Reload before retrying."); }
        catch (DbUpdateException e) when (e.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        { return Conflict("This record already exists. Reload before retrying."); }
    }
}
