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
        if (!BranchEntryRules.IsDecisionAllowed(entry.Kind, input.Status))
            return BadRequest("Invalid decision for this record.");
        if (!BranchEntryRules.CanStillDecide(entry.Kind, entry.Status, input.Status))
            return Conflict("This item has already been reviewed.");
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
        return await Save(ct);
    }

    [HttpPost("warehouse-requests"), Authorize(Roles = SystemRoles.BranchManager)]
    public async Task<IActionResult> RequestWarehouse(WarehouseRequest input, CancellationToken ct)
    {
        var location = await BranchIdAsync(ct);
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
            var entry = NewEntry(
                location.Value,
                BranchEntryRules.WarehouseRequest,
                BranchEntryRules.Pending,
                "",
                line.SkuId,
                line.Quantity
            );
            entry.RequestGroupId = group;
            entry.DestinationId = input.DestinationId;
            db.BranchEntries.Add(entry);
        }
        return await Save(ct);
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
