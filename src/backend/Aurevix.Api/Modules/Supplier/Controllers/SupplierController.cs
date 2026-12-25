using System.Security.Claims;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Purchasing.Notifications;
using Aurevix.Api.Shared.Email;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Supplier;

/// <summary>The supplier and buyer workspaces, the supplier profile and the supplier notifications.</summary>
public sealed class SupplierController(
    ApplicationDbContext db,
    SupplierDirectory directory,
    SupplierPortalService portal
) : SupplierPortalControllerBase(db)
{
    [HttpGet("workspace"), Authorize(Roles = Seller)]
    public async Task<IActionResult> Workspace(CancellationToken ct) =>
        Ok(await portal.WorkspaceAsync(Actor, false, ct));

    [HttpGet(Purchasing), Authorize(Roles = Buyer)]
    public async Task<IActionResult> BuyerInbox(CancellationToken ct) =>
        Ok(await portal.WorkspaceAsync(Actor, true, ct));

    [HttpPut("profile"), Authorize(Roles = Seller)]
    public async Task<IActionResult> Profile(ProfileInput input, CancellationToken ct)
    {
        if (input.Theme is not ("light" or "dark") || input.Phone.Any(c => !char.IsDigit(c) && !" +-().".Contains(c)))
            return BadRequest(new { message = "Check your phone number and theme." });
        var user = await Db.Users.SingleAsync(u => u.Id == Actor, ct);
        var settings = await Db.SupplierProfiles.FindAsync([Actor], ct);
        if (settings == null)
        {
            settings = new SupplierProfile { UserId = Actor };
            Db.SupplierProfiles.Add(settings);
        }
        if (input.Version != settings.Version)
            return Stale();
        user.FullName = input.Name.Trim();
        if ((user.PhoneNumber ?? "") != input.Phone.Trim())
        {
            user.PhoneNumber = input.Phone.Trim();
            user.PhoneNumberConfirmed = false;
        }
        user.ConcurrencyStamp = Guid.NewGuid().ToString();
        settings.Company = input.Company.Trim();
        settings.Theme = input.Theme;
        settings.Notifications = input.Notifications;
        settings.Version++;
        return await Save(ct);
    }

    [HttpPost("messages"), Authorize(Roles = Seller)]
    public Task<IActionResult> Message(MessageInput input, CancellationToken ct) => Send(input, false, ct);

    [HttpPost(Purchasing + "/messages"), Authorize(Roles = Buyer)]
    public Task<IActionResult> Reply(MessageInput input, CancellationToken ct) => Send(input, true, ct);

    private async Task<IActionResult> Send(MessageInput input, bool buyer, CancellationToken ct)
    {
        if (!await directory.Users(buyer ? Seller : Buyer).AnyAsync(u => u.Id == input.ContactId && u.Id != Actor, ct))
            return NotFound();
        portal.RecordEvent(
            buyer ? input.ContactId : Actor,
            buyer ? Actor : input.ContactId,
            buyer,
            "Chat",
            "",
            "Message",
            input.Text.Trim()
        );
        return await Save(ct);
    }

    [HttpPost("notifications/{id:guid}/dismiss"), Authorize(Roles = Seller)]
    public async Task<IActionResult> Dismiss(Guid id, CancellationToken ct)
    {
        var item = await Db.SupplierEvents.SingleOrDefaultAsync(
            e => e.Id == id && e.SupplierId == Actor && e.FromBuyer,
            ct
        );
        if (item == null)
            return NotFound();
        item.Dismissed = true;
        return await Save(ct);
    }

    [HttpPost("messages/{contactId}/read"), Authorize(Roles = Seller)]
    public async Task<IActionResult> Read(string contactId, CancellationToken ct)
    {
        await Db
            .SupplierEvents.Where(e =>
                e.SupplierId == Actor && e.BuyerId == contactId && e.FromBuyer && e.Kind == "Chat" && !e.Read
            )
            .ExecuteUpdateAsync(set => set.SetProperty(e => e.Read, true), ct);
        return NoContent();
    }
}
