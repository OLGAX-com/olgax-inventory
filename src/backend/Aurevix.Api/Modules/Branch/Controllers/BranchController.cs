using Aurevix.Api.Modules.Warehouse;
using System.Security.Claims;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Branch;

[ApiController, BranchConflicts, Route("api/branch"), Authorize(Roles = SystemRoles.BranchUsers)]
public sealed class BranchController(ApplicationDbContext db, BranchWorkspaceService workspaces,
    WarehouseReplenishment supply, WarehouseWorkflowService workflow) : ControllerBase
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

    [HttpGet("warehouse-products"), Authorize(Roles = SystemRoles.BranchManager)]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> WarehouseProducts([FromQuery] string? q, CancellationToken ct)
    {
        var location = await BranchIdAsync(ct);
        if (location == null) return Forbid();
        var destination = await supply.DestinationAsync(location.Value, Actor, ct);
        if (destination == null)
            return Conflict("No active central warehouse is mapped to this branch. Ask an administrator to check the warehouse assignment and central location code.");
        var products = await supply.CatalogAsync(destination.Id, ct);
        var search = q?.Trim() ?? "";
        return Ok(new
        {
            warehouse = new { destination.Id, destination.Name },
            products = products.Where(item => search.Length == 0 || item.Matches(search)),
        });
    }

    [HttpPost("warehouse-requests"), Authorize(Roles = SystemRoles.BranchManager)]
    public async Task<IActionResult> RequestWarehouse(WarehouseRequest input, CancellationToken ct)
    {
        var location = await BranchIdAsync(ct);
        if (location == null)
            return Forbid();
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        await supply.LockAsync(ct);
        var warehouse = await supply.DestinationAsync(location.Value, Actor, ct);
        if (warehouse == null || warehouse.Id != input.DestinationId)
            return BadRequest("Select the active central warehouse assigned to this branch.");
        if (input.SubmissionId == Guid.Empty) return BadRequest("Invalid submission ID.");
        var groupId = input.SubmissionId ?? Guid.NewGuid();
        if (input.SubmissionId.HasValue && await db.BranchEntries.AnyAsync(e => e.RequestGroupId == groupId || e.Id == groupId, ct))
        {
            var prior = await (from e in db.BranchEntries
                join evt in db.BranchRequestEvents on e.Id equals evt.EntryId
                where e.RequestGroupId == groupId && e.ActorId == Actor && e.LocationId == location.Value &&
                    e.DestinationId == warehouse.Id && e.Kind == BranchEntryRules.WarehouseRequest &&
                    evt.Stage == BranchEntryRules.Pending
                select new { e.Priority, e.ProductSkuId, evt }).ToListAsync(ct);
            var idsToVerify = input.Lines.Where(l => l.StockItemId.HasValue).Select(l => l.StockItemId!.Value).ToArray();
            var stockSkus = await db.WarehouseStockItems.Where(s =>
                s.WarehouseCode == Warehouse.Domain.WarehouseDefaults.DefaultWarehouseCode && idsToVerify.Contains(s.Id))
                .ToDictionaryAsync(s => s.Id, s => s.Sku, ct);
            if (prior.Count != input.Lines.Length || prior.Any(row =>
                row.Priority != input.Priority || row.evt.Title != input.Title.Trim() ||
                row.evt.RequiredOn != input.RequiredOn || row.evt.Comment != input.Reason.Trim() ||
                row.evt.AdditionalNotes != input.AdditionalNotes?.Trim() ||
                input.Lines.Count(l => l.Quantity == row.evt.Quantity &&
                    (l.SkuId == null || row.ProductSkuId == l.SkuId) &&
                    (l.StockItemId == null || stockSkus.GetValueOrDefault(l.StockItemId.Value) == row.evt.WarehouseSku) &&
                    (l.Sku == null ? l.SkuId != null || l.StockItemId != null :
                        string.Equals(l.Sku.Trim(), row.evt.WarehouseSku, StringComparison.OrdinalIgnoreCase))) != 1))
                return Conflict("The submission ID is already in use. Check the request list.");
            var reference = await db.WarehouseBranchRequests.Where(r => r.BranchEntryGroupId == groupId &&
                r.BranchLocationId == location.Value).Select(r => r.RequestCode).SingleOrDefaultAsync(ct);
            if (reference != null) Response.Headers["X-Warehouse-Request"] = reference;
            Response.Headers["X-Request-Id"] = groupId.ToString();
            return NoContent();
        }
        if (!BranchEntryRules.Priorities.Contains(input.Priority))
            return BadRequest("Select a valid request priority.");
        var today = DateOnly.FromDateTime(DateTime.UtcNow.AddMinutes(330)); // Sri Lanka business date
        if (input.RequiredOn < today)
            return BadRequest("Required delivery date cannot be in the past.");
        if (input.Lines.Sum(line => (long)line.Quantity) > int.MaxValue)
            return BadRequest("The total number of units is too large.");
        var ids = input.Lines.All(l => l.StockItemId.HasValue)
            ? input.Lines.Select(l => l.StockItemId!.Value).ToArray() : null;
        var products = await supply.CatalogAsync(warehouse.Id, ct, ids);
        var selected = new List<ReplenishmentProduct>();
        foreach (var line in input.Lines)
        {
            if (line.StockItemId == null && line.SkuId == null && string.IsNullOrWhiteSpace(line.Sku))
                return BadRequest("Select a product from warehouse inventory.");
            // Retain compatibility with clients that send only a registered SKU ID or warehouse SKU.
            var matches = products.Where(p =>
                (!line.StockItemId.HasValue || p.StockItemId == line.StockItemId) &&
                (!line.SkuId.HasValue || p.SkuId == line.SkuId) &&
                (line.Sku == null || string.Equals(p.Sku, line.Sku.Trim(), StringComparison.OrdinalIgnoreCase)))
                .ToList();
            if (matches.Count != 1 || matches[0].Status != "Active")
                return BadRequest("A selected warehouse product is unavailable. Reload products and check the selection.");
            var item = matches[0];
            if (line.Quantity <= 0 || line.Quantity > item.StockQty)
                return BadRequest($"Request between 1 and {item.StockQty} units of {item.Sku}. Reload products for current availability.");
            if (selected.Any(p => p.StockItemId == item.StockItemId || (p.SkuId != null && p.SkuId == item.SkuId)))
                return BadRequest("Select distinct active SKUs.");
            selected.Add(item);
        }

        var submitted = DateTime.UtcNow;
        for (int i = 0; i < selected.Count; i++)
        {
            var entry = NewEntry(location.Value, BranchEntryRules.WarehouseRequest, BranchEntryRules.Pending,
                input.Reason.Trim(), await supply.RegistryIdAsync(selected[i], ct), input.Lines[i].Quantity);
            if (i == 0) entry.Id = groupId;
            entry.RequestGroupId = groupId;
            entry.DestinationId = input.DestinationId;
            entry.Priority = input.Priority;
            entry.CreatedUtc = submitted;
            db.BranchEntries.Add(entry);
            RecordSubmission(entry, input, selected[i].Sku);
        }
        await db.SaveChangesAsync(ct);
        await workflow.SyncBranchEntriesAsync(ct, groupId);
        var code = await db.WarehouseBranchRequests.Where(r => r.BranchEntryGroupId == groupId &&
            r.BranchLocationId == location.Value).Select(r => r.RequestCode).SingleAsync(ct);
        await transaction.CommitAsync(ct);
        Response.Headers["X-Warehouse-Request"] = code;
        Response.Headers["X-Request-Id"] = groupId.ToString();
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
