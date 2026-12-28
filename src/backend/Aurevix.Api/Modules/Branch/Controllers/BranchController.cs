using System.Security.Claims;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Branch;

[ApiController, BranchConflicts, Route("api/branch"), Authorize(Roles = SystemRoles.BranchUsers)]
public sealed class BranchController(ApplicationDbContext db, BranchWorkspaceService workspaces) : ControllerBase
{
    private string Actor => User.FindFirstValue(ClaimTypes.NameIdentifier)!;
    private string ActorName => User.FindFirstValue(ClaimTypes.Name) ?? Actor;
    private bool Manager => User.IsInRole(SystemRoles.BranchManager);
    private IQueryable<BranchMember> Membership => workspaces.Membership(Actor);

    [HttpGet("workspace")]
    public async Task<IActionResult> Workspace(CancellationToken ct)
    {
        var workspace = await workspaces.FindAsync(Actor, Manager, ct);
        return workspace is null ? Forbid() : Ok(workspace);
    }

    [HttpPut("stock")]
    public async Task<IActionResult> Count(StockCount input, CancellationToken ct)
    {
        var branch = await BranchIdAsync(ct);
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
        db.BranchEntries.Add(
            NewEntry(
                branch.Value,
                BranchEntryRules.Count,
                BranchEntryRules.Recorded,
                input.Reason.Trim(),
                input.SkuId,
                change
            )
        );
        return await Save(ct);
    }

    [HttpPost("entries")]
    public async Task<IActionResult> Create(EntryInput input, CancellationToken ct)
    {
        var branch = await BranchIdAsync(ct);
        if (branch == null)
            return Forbid();
        var kind = input.Kind;
        if (!BranchEntryRules.UserKinds.Contains(kind))
            return BadRequest("Unknown operation.");
        if (kind == BranchEntryRules.Request && string.IsNullOrWhiteSpace(input.Note))
            return BadRequest("Describe the reason for this request.");
        if (kind == BranchEntryRules.Request && Manager)
            return BadRequest("Use a warehouse request for manager replenishment.");
        if (kind == BranchEntryRules.Task && !Manager)
            return Forbid();
        var problem = BranchEntryRules.IsForMember(kind)
            ? await MemberEntryProblem(branch.Value, input, ct)
            : await ProductEntryProblem(branch.Value, input, ct);
        if (problem is not null)
            return BadRequest(problem);
        if (
            input.Priority != null
            && (kind != BranchEntryRules.Request || !BranchEntryRules.Priorities.Contains(input.Priority))
        )
            return BadRequest("Invalid priority.");

        var entry = NewEntry(
            branch.Value,
            kind,
            BranchEntryRules.FirstStatus(kind),
            input.Note.Trim(),
            input.SkuId,
            input.Quantity
        );
        entry.Priority = input.Priority;
        entry.RecipientId = input.RecipientId;
        db.BranchEntries.Add(entry);
        if (kind == BranchEntryRules.Request)
            RecordSubmission(entry);
        return await Save(ct);
    }

    /// <summary>A task goes to branch staff. A message goes to any other member of the same branch.</summary>
    private async Task<string?> MemberEntryProblem(Guid branch, EntryInput input, CancellationToken ct)
    {
        if (
            input.RecipientId == Actor
            || string.IsNullOrWhiteSpace(input.Note)
            || input.SkuId != null
            || input.Quantity != 0
        )
            return "Choose another member and enter a message.";
        var members = workspaces.ActiveMembers(branch, staffOnly: input.Kind == BranchEntryRules.Task);
        return await members.AnyAsync(x => x.UserId == input.RecipientId, ct) ? null : "Invalid recipient.";
    }

    private async Task<string?> ProductEntryProblem(Guid branch, EntryInput input, CancellationToken ct)
    {
        if (
            input.RecipientId != null
            || input.SkuId == null
            || input.Quantity <= 0
            || !await ActiveSku(input.SkuId.Value, ct)
        )
            return "Choose an active SKU and positive quantity.";
        // A branch can request a product it never had. It can report problems only with its own stock.
        var needsStock = input.Kind != BranchEntryRules.Request;
        return
            needsStock
            && !await db.BranchStocks.AnyAsync(s => s.LocationId == branch && s.ProductSkuId == input.SkuId, ct)
            ? "This SKU has no inventory at your branch."
            : null;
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
        var isTask = entry.Kind == BranchEntryRules.Task;
        if (isTask ? entry.RecipientId != Actor : !Manager)
            return Forbid();
        if (entry.Kind == BranchEntryRules.Request && entry.ActorId == Actor)
            return Forbid();
        if (!BranchEntryRules.IsDecisionAllowed(entry.Kind, input.Status))
            return BadRequest("Invalid decision for this record.");
        if (!BranchEntryRules.CanStillDecide(entry.Kind, entry.Status, input.Status))
            return Conflict("This item has already been reviewed.");
        if (entry.Kind == BranchEntryRules.Request && input.Status == "Rejected" && string.IsNullOrWhiteSpace(input.Comment))
            return BadRequest("Provide a reason for rejecting the request.");
        if (input.Status == BranchEntryRules.Removed)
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
                    BranchEntryRules.Count,
                    BranchEntryRules.Recorded,
                    $"Removal approved for {entry.Id}",
                    entry.ProductSkuId,
                    -entry.Quantity
                )
            );
        }
        entry.Status = input.Status;
        entry.ReviewedById = Actor;
        entry.ReviewedUtc = DateTime.UtcNow;
        if (entry.Kind == BranchEntryRules.Request)
            db.BranchRequestEvents.Add(new BranchRequestEvent
            {
                EntryId = entry.Id,
                Actor = ActorName,
                OccurredUtc = entry.ReviewedUtc.Value,
                Stage = input.Status,
                Quantity = entry.Quantity,
                Comment = input.Comment?.Trim(),
            });
        return await Save(ct);
    }

    [HttpPost("warehouse-requests"), Authorize(Roles = SystemRoles.BranchManager)]
    public async Task<IActionResult> RequestWarehouse(WarehouseRequest input, CancellationToken ct)
    {
        var location = await BranchIdAsync(ct);
        if (location == null)
            return Forbid();
        var warehouse = await db.Locations.AsNoTracking().SingleOrDefaultAsync(
            x => x.Id == input.DestinationId && x.Type == "Warehouse" && x.Status == "Active",
            ct
        );
        if (warehouse == null || warehouse.Code != Warehouse.Domain.WarehouseDefaults.DefaultWarehouseCode)
            return BadRequest("Select the active central warehouse.");
        if (!BranchEntryRules.Priorities.Contains(input.Priority))
            return BadRequest("Select a valid request priority.");
        var today = DateOnly.FromDateTime(DateTime.UtcNow.AddMinutes(330)); // Sri Lanka business date
        if (input.RequiredOn < today)
            return BadRequest("Required delivery date cannot be in the past.");
        if (input.Lines.Sum(line => (long)line.Quantity) > int.MaxValue)
            return BadRequest("The total number of units is too large.");
        var suppliedCodes = input.Lines.Where(line => !string.IsNullOrWhiteSpace(line.Sku))
            .Select(line => line.Sku!.Trim()).ToArray();
        if (suppliedCodes.Distinct(StringComparer.OrdinalIgnoreCase).Count() != suppliedCodes.Length)
            return BadRequest("Select distinct active SKUs.");

        var warehouseItems = await db
            .WarehouseStockItems.Where(s => s.WarehouseCode == warehouse.Code)
            .ToListAsync(ct);
        var warehouseSkus = new List<string>(input.Lines.Length);

        var resolvedSkuIds = new List<Guid>(input.Lines.Length);
        var quantities = new List<int>(input.Lines.Length);

        foreach (var line in input.Lines)
        {
            if (line.Quantity <= 0)
                return BadRequest("Enter a positive quantity for every line.");

            Guid? skuId = line.SkuId;
            if (skuId.HasValue)
            {
                var skuEntity = await db.ProductSkus.AsNoTracking().SingleOrDefaultAsync(
                    s => s.Id == skuId.Value && db.Products.Any(p => p.Id == s.ProductId && p.Status == "Active"),
                    ct
                );
                if (skuEntity == null)
                    return BadRequest("Select distinct active SKUs.");

                var stocked = warehouseItems.FirstOrDefault(w =>
                    !w.IsQuarantined &&
                    (w.MasterProductSkuId == skuEntity.Id ||
                        (w.MasterProductSkuId == null && string.Equals(w.NormalizedSku, skuEntity.NormalizedSku, StringComparison.OrdinalIgnoreCase))) &&
                    (string.IsNullOrWhiteSpace(line.Sku) || string.Equals(w.Sku, line.Sku.Trim(), StringComparison.OrdinalIgnoreCase)));
                if (stocked == null)
                    return BadRequest("Choose a matching non-quarantined product from the warehouse catalog.");
                warehouseSkus.Add(stocked.Sku);
                resolvedSkuIds.Add(skuEntity.Id);
            }
            else if (!string.IsNullOrWhiteSpace(line.Sku))
            {
                var normalizedSku = line.Sku.Trim().ToUpperInvariant();
                var stockItem = warehouseItems.FirstOrDefault(w =>
                    string.Equals(w.NormalizedSku, normalizedSku, StringComparison.OrdinalIgnoreCase)
                    || string.Equals(w.Sku, line.Sku.Trim(), StringComparison.OrdinalIgnoreCase)
                );
                if (stockItem == null || stockItem.IsQuarantined)
                    return BadRequest($"SKU {line.Sku.Trim()} was not found in {warehouse.Name}.");

                var existingSku = stockItem.MasterProductSkuId.HasValue
                    ? await db.ProductSkus.SingleOrDefaultAsync(s => s.Id == stockItem.MasterProductSkuId.Value, ct)
                    : await db.ProductSkus.FirstOrDefaultAsync(s => s.NormalizedSku == normalizedSku, ct);

                warehouseSkus.Add(stockItem.Sku);
                if (existingSku != null && !await ActiveSku(existingSku.Id, ct))
                    return BadRequest("Choose an active product.");
                if (existingSku == null)
                {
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

                    var unit = db.Units.Local.FirstOrDefault(u => u.NormalizedName == "UNIT")
                        ?? await db.Units.FirstOrDefaultAsync(u => u.NormalizedName == "UNIT", ct);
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
        var submitted = DateTime.UtcNow;
        for (int i = 0; i < resolvedSkuIds.Count; i++)
        {
            var entry = NewEntry(
                location.Value,
                BranchEntryRules.WarehouseRequest,
                BranchEntryRules.Pending,
                input.Reason.Trim(),
                resolvedSkuIds[i],
                quantities[i]
            );
            entry.RequestGroupId = group;
            entry.DestinationId = input.DestinationId;
            entry.Priority = input.Priority;
            entry.CreatedUtc = submitted;
            db.BranchEntries.Add(entry);
            RecordSubmission(entry, input, warehouseSkus[i]);
        }
        await db.SaveChangesAsync(ct);
        Response.Headers["X-Request-Id"] = group.ToString();
        return NoContent();
    }

    [HttpPost("report-exports"), Authorize(Roles = SystemRoles.BranchManager)]
    public async Task<IActionResult> Export(ExportInput input, CancellationToken ct)
    {
        var location = await BranchIdAsync(ct);
        if (location == null)
            return Forbid();
        if (!BranchEntryRules.Reports.Contains(input.Report) || !BranchEntryRules.ExportFormats.Contains(input.Format))
            return BadRequest("Unknown export format or report.");
        db.BranchEntries.Add(
            NewEntry(
                location.Value,
                BranchEntryRules.ReportExport,
                "Requested",
                $"{input.Report} · {input.Format}",
                null,
                0
            )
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
        if (!BranchEntryRules.Themes.Contains(input.Theme))
            return BadRequest("Choose the light or dark theme.");
        var member = await Membership.SingleOrDefaultAsync(ct);
        if (member == null)
            return Forbid();
        member.Theme = input.Theme;
        return await Save(ct);
    }

    private Task<Guid?> BranchIdAsync(CancellationToken ct) =>
        Membership.Select(x => (Guid?)x.LocationId).SingleOrDefaultAsync(ct);

    private Task<bool> ActiveSku(Guid id, CancellationToken ct) =>
        db.ProductSkus.AnyAsync(
            x => x.Id == id && db.Products.Any(p => p.Id == x.ProductId && p.Status == "Active"),
            ct
        );

    private void RecordSubmission(BranchEntry entry, WarehouseRequest? request = null, string? sku = null) =>
        db.BranchRequestEvents.Add(new BranchRequestEvent
        {
            EntryId = entry.Id,
            Stage = BranchEntryRules.Pending,
            OccurredUtc = entry.CreatedUtc,
            Actor = ActorName,
            Quantity = entry.Quantity,
            Comment = entry.Note,
            Title = request?.Title.Trim(),
            RequiredOn = request?.RequiredOn,
            AdditionalNotes = request?.AdditionalNotes?.Trim(),
            WarehouseSku = sku,
        });

    private BranchEntry NewEntry(Guid location, string kind, string status, string note, Guid? sku, int quantity) =>
        new()
        {
            Id = Guid.NewGuid(),
            ActorId = Actor,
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
        await db.SaveChangesAsync(ct);
        return NoContent();
    }
}
