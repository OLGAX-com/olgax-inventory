using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Aurevix.Api.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Aurevix.Api.Modules.Branch;

public record StockCount(
    Guid SkuId,
    [Range(0, int.MaxValue)] int Quantity,
    Guid? ExpectedVersion,
    [Required, MaxLength(500)] string Reason,
    [Range(0, int.MaxValue)] int? Threshold
);

public record EntryInput(
    string Kind,
    Guid? SkuId,
    int Quantity,
    [MaxLength(1000)] string Note,
    string? RecipientId,
    string? Priority = null
);

public record ReviewInput(string Status, Guid? ExpectedVersion = null);

public record ThemeInput(string Theme);

[ApiController, Route("api/branch"), Authorize(Roles = "BranchManager,BranchStaff")]
public sealed class BranchController(ApplicationDbContext db) : ControllerBase
{
    private string? Actor => User.FindFirstValue(ClaimTypes.NameIdentifier);
    private bool Manager => User.IsInRole("BranchManager");
    private IQueryable<BranchMember> Membership =>
        db.BranchMembers.Where(x =>
            x.UserId == Actor && x.User.IsActive && x.Location.Type == "Branch" && x.Location.Status == "Active"
        );

    [HttpGet("workspace")]
    public async Task<IActionResult> Workspace(CancellationToken ct)
    {
        var member = await Membership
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
            return Forbid();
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
        var members = await db
            .BranchMembers.Where(x =>
                x.LocationId == location
                && x.User.IsActive
                && db.UserRoles.Any(r =>
                    r.UserId == x.UserId
                    && db.Roles.Any(role =>
                        role.Id == r.RoleId && (role.Name == "BranchManager" || role.Name == "BranchStaff")
                    )
                )
            )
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
                    x.Kind == "Message"
                        ? x.ActorId == Actor || x.RecipientId == Actor
                        : Manager || x.ActorId == Actor || x.RecipientId == Actor
                )
            )
            .OrderByDescending(x => x.CreatedUtc)
            .ToListAsync(ct);
        var warehouses = Manager
            ? await db
                .Locations.Where(x => x.Type == "Warehouse" && x.Status == "Active")
                .OrderBy(x => x.Name)
                .Select(x => new { x.Id, x.Name })
                .ToListAsync(ct)
            : [];
        return Ok(
            new
            {
                member,
                stocks,
                catalog,
                members,
                entries,
                warehouses,
            }
        );
    }

    [HttpPut("stock")]
    public async Task<IActionResult> Count(StockCount input, CancellationToken ct)
    {
        var branch = await Membership.Select(x => (Guid?)x.LocationId).SingleOrDefaultAsync(ct);
        if (branch == null || (!Manager && input.Threshold.HasValue))
            return Forbid();
        if (!await ActiveSku(input.SkuId, ct))
            return BadRequest("Choose an active SKU.");
        var stock = await db.BranchStocks.FindAsync([branch.Value, input.SkuId], ct);
        if (stock?.Version != input.ExpectedVersion)
            return Conflict("Stock changed. Reload the count.");
        if (stock == null)
        {
            if (!Manager)
                return Forbid();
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
        if (branch == null)
            return Forbid();
        var kind = input.Kind;
        if (kind is not ("Request" or "Damage" or "Expiry" or "Near expiry" or "Task" or "Message" or "Scan"))
            return BadRequest("Unknown operation.");
        if (kind == "Request" && Manager)
            return BadRequest("Use a warehouse request for manager replenishment.");
        if (kind == "Task" && !Manager)
            return Forbid();
        if (kind is "Task" or "Message")
        {
            if (
                input.RecipientId == Actor
                || string.IsNullOrWhiteSpace(input.Note)
                || input.SkuId != null
                || input.Quantity != 0
            )
                return BadRequest("Choose another member and enter a message.");
            var recipient = db.BranchMembers.Where(x =>
                x.LocationId == branch && x.UserId == input.RecipientId && x.User.IsActive
            );
            recipient = recipient.Where(x =>
                db.UserRoles.Any(r =>
                    r.UserId == x.UserId
                    && db.Roles.Any(role =>
                        role.Id == r.RoleId && (role.Name == "BranchManager" || role.Name == "BranchStaff")
                    )
                )
            );
            if (kind == "Task")
                recipient = recipient.Where(x =>
                    db.UserRoles.Any(r =>
                        r.UserId == x.UserId && db.Roles.Any(role => role.Id == r.RoleId && role.Name == "BranchStaff")
                    )
                );
            if (!await recipient.AnyAsync(ct))
                return BadRequest("Invalid recipient.");
        }
        else
        {
            if (
                input.RecipientId != null
                || input.SkuId == null
                || input.Quantity <= 0
                || !await ActiveSku(input.SkuId.Value, ct)
            )
                return BadRequest("Choose an active SKU and positive quantity.");
            if (
                kind != "Request"
                && !await db.BranchStocks.AnyAsync(s => s.LocationId == branch && s.ProductSkuId == input.SkuId, ct)
            )
                return BadRequest("This SKU has no inventory at your branch.");
        }
        if (input.Priority != null && (kind != "Request" || input.Priority is not ("Low" or "Medium" or "High")))
            return BadRequest("Invalid priority.");
        var status = kind switch
        {
            "Message" => "Sent",
            "Scan" => "Recorded",
            _ => "Pending",
        };
        var entry = NewEntry(branch.Value, kind, status, input.Note.Trim(), input.SkuId, input.Quantity);
        entry.Priority = input.Priority;
        entry.RecipientId = input.RecipientId;
        db.BranchEntries.Add(entry);
        return await Save(ct);
    }

    [HttpPatch("entries/{id:guid}")]
    public async Task<IActionResult> Review(Guid id, ReviewInput input, CancellationToken ct)
    {
        var entry = await db.BranchEntries.SingleOrDefaultAsync(
            e => e.Id == id && Membership.Any(m => m.LocationId == e.LocationId),
            ct
        );
        if (entry == null)
            return NotFound();
        if (entry.Kind == "Task")
        {
            if (entry.RecipientId != Actor)
                return Forbid();
            if (input.Status is not ("Completed" or "Acknowledged"))
                return BadRequest();
        }
        else
        {
            if (!Manager)
                return Forbid();
            var allowed = entry.Kind switch
            {
                "Request" => input.Status is "Approved" or "Rejected",
                "Damage" or "Expiry" => input.Status is "Resolved" or "Removed",
                "Near expiry" => input.Status == "Resolved",
                _ => false,
            };
            if (!allowed)
                return BadRequest("Invalid decision for this record.");
        }
        if (
            entry.Status != "Pending"
            && !(entry.Kind == "Task" && entry.Status == "Acknowledged" && input.Status == "Completed")
        )
            return Conflict("This item has already been reviewed.");
        if (input.Status == "Removed")
        {
            var stock = await db.BranchStocks.FindAsync([entry.LocationId, entry.ProductSkuId], ct);
            if (stock == null || stock.Version != input.ExpectedVersion)
                return Conflict("Reload the current stock count.");
            if (entry.Quantity > stock.Quantity)
                return Conflict("Reported quantity exceeds current branch stock.");
            stock.Quantity -= entry.Quantity;
            stock.Version = Guid.NewGuid();
            db.BranchEntries.Add(
                NewEntry(
                    entry.LocationId,
                    "Count",
                    "Recorded",
                    $"Removal approved for {entry.Id}",
                    entry.ProductSkuId,
                    -entry.Quantity
                )
            );
        }
        entry.Status = input.Status;
        entry.ReviewedById = Actor;
        entry.ReviewedUtc = DateTime.UtcNow;
        return await Save(ct);
    }

    public record RequestLine(Guid SkuId, [Range(1, int.MaxValue)] int Quantity);

    public record WarehouseRequest(Guid DestinationId, [Required, MinLength(1), MaxLength(100)] RequestLine[] Lines);

    [HttpPost("warehouse-requests"), Authorize(Roles = "BranchManager")]
    public async Task<IActionResult> RequestWarehouse(WarehouseRequest input, CancellationToken ct)
    {
        var location = await Membership.Select(x => (Guid?)x.LocationId).SingleOrDefaultAsync(ct);
        if (location == null)
            return Forbid();
        if (
            !await db.Locations.AnyAsync(
                x => x.Id == input.DestinationId && x.Type == "Warehouse" && x.Status == "Active",
                ct
            )
        )
            return BadRequest("Select an active warehouse.");
        var ids = input.Lines.Select(x => x.SkuId).ToArray();
        if (
            ids.Distinct().Count() != ids.Length
            || ids.Length
                != await db.ProductSkus.CountAsync(
                    s => ids.Contains(s.Id) && db.Products.Any(p => p.Id == s.ProductId && p.Status == "Active"),
                    ct
                )
        )
            return BadRequest("Select distinct active SKUs.");
        var group = Guid.NewGuid();
        foreach (var line in input.Lines)
        {
            var entry = NewEntry(location.Value, "Warehouse request", "Pending", "", line.SkuId, line.Quantity);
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
        if (location == null)
            return Forbid();
        if (
            input.Report is not ("Inventory" or "Low stock" or "Movement" or "Exceptions")
            || input.Format is not ("CSV" or "Print")
        )
            return BadRequest("Unknown export format or report.");
        db.BranchEntries.Add(
            NewEntry(location.Value, "Report export", "Requested", $"{input.Report} · {input.Format}", null, 0)
        );
        return await Save(ct);
    }

    [HttpPut("notifications/read")]
    public async Task<IActionResult> ReadNotifications(CancellationToken ct)
    {
        var member = await Membership.SingleOrDefaultAsync(ct);
        if (member == null)
            return Forbid();
        member.NotificationsReadUtc = DateTime.UtcNow;
        return await Save(ct);
    }

    [HttpPut("settings")]
    public async Task<IActionResult> Settings(ThemeInput input, CancellationToken ct)
    {
        if (input.Theme is not ("dark" or "light"))
            return BadRequest();
        var member = await Membership.SingleOrDefaultAsync(ct);
        if (member == null)
            return Forbid();
        member.Theme = input.Theme;
        return await Save(ct);
    }

    private Task<bool> ActiveSku(Guid id, CancellationToken ct) =>
        db.ProductSkus.AnyAsync(
            x => x.Id == id && db.Products.Any(p => p.Id == x.ProductId && p.Status == "Active"),
            ct
        );

    private BranchEntry NewEntry(Guid location, string kind, string status, string note, Guid? sku, int quantity) =>
        new()
        {
            Id = Guid.NewGuid(),
            ActorId = Actor!,
            LocationId = location,
            Kind = kind,
            Status = status,
            Note = note,
            ProductSkuId = sku,
            Quantity = quantity,
            CreatedUtc = DateTime.UtcNow,
        };

    private async Task<IActionResult> Save(CancellationToken ct)
    {
        try
        {
            await db.SaveChangesAsync(ct);
            return NoContent();
        }
        catch (DbUpdateConcurrencyException)
        {
            return Conflict("This record changed. Reload before retrying.");
        }
        catch (DbUpdateException e)
            when (e.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            return Conflict("This record already exists. Reload before retrying.");
        }
    }
}
