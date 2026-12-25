using Aurevix.Api.Auth;
using Aurevix.Api.Modules.Warehouse.Contracts;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse;

public sealed partial class WarehouseWorkflowService
{
    // This schema is a shared, role-targeted inbox. Preferences are per account.
    private IQueryable<WarehouseNotificationRecord> Inbox(string role) =>
        db.WarehouseNotifications.Where(n =>
            n.WarehouseCode == DefaultWarehouseCode && !n.IsDismissed && (n.TargetRole == "All" || n.TargetRole == role)
        );

    public async Task MarkAllNotificationsReadAsync(string role, CancellationToken ct)
    {
        foreach (var n in await Inbox(role).Where(n => !n.IsRead).ToListAsync(ct))
            n.IsRead = true;
        await db.SaveChangesAsync(ct);
    }

    public async Task DismissNotificationAsync(Guid id, string role, CancellationToken ct)
    {
        var notification = await Inbox(role).SingleOrDefaultAsync(n => n.Id == id, ct)
            ?? throw new WarehouseNotFoundException("Notification not found.");
        notification.IsDismissed = true;
        await db.SaveChangesAsync(ct);
    }

    public async Task SendChatMessageAsync(string slug, string senderUsername, string body, CancellationToken ct)
    {
        var convo = await db
            .WarehouseChatConversations.Include(c => c.Messages)
            .SingleOrDefaultAsync(
                c =>
                    c.WarehouseCode == DefaultWarehouseCode
                    && c.Slug == slug
                    && (c.ParticipantAUsername == senderUsername || c.ParticipantBUsername == senderUsername),
                ct
            )
            ?? throw new WarehouseNotFoundException($"Conversation '{slug}' was not found.");

        var recipient =
            convo.ParticipantAUsername == senderUsername ? convo.ParticipantBUsername : convo.ParticipantAUsername;
        if (!await EligibleWarehouseUsers().AnyAsync(u => u.UserName == recipient, ct))
            throw new WarehouseNotFoundException("Conversation unavailable.");
        var trimmed = body.Trim();
        if (trimmed.Length is 0 or > WarehouseLimits.ChatMessageLength)
            throw new WarehouseValidationException(
                nameof(body),
                $"Enter a message of 1 to {WarehouseLimits.ChatMessageLength:N0} characters."
            );
        var msg = new WarehouseChatMessage
        {
            Id = Guid.NewGuid(),
            ConversationId = convo.Id,
            SenderUsername = senderUsername,
            Body = trimmed,
            SentAtUtc = DateTimeOffset.UtcNow,
        };
        db.WarehouseChatMessages.Add(msg);
        convo.LastSnippet = Limit(trimmed, WarehouseLimits.ChatSnippetLength);
        convo.UpdatedAtUtc = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
    }

    private IQueryable<ApplicationUser> EligibleWarehouseUsers() =>
        db.Users.Where(u =>
            u.IsActive
            && u.AccountSetup == AccountSetupState.Complete
            && db.UserRoles.Any(ur =>
                ur.UserId == u.Id
                && db.Roles.Any(r =>
                    r.Id == ur.RoleId
                    && (r.Name == SystemRoles.WarehouseManager || r.Name == SystemRoles.WarehouseStaff)
                )
            )
        );

    // Retain participant-only legacy threads for the existing staff client.
    public async Task<string> StartNewChatAsync(string currentUsername, StartChatInput input, CancellationToken ct)
    {
        var normalized = input.Username.Trim().TrimStart('@').ToUpperInvariant();
        var user = await EligibleWarehouseUsers().SingleOrDefaultAsync(u => u.NormalizedUserName == normalized, ct);
        if (user?.UserName is not { } peer || peer == currentUsername || peer.Length > 120)
            throw new WarehouseNotFoundException("Warehouse contact unavailable.");
        var existing = await db.WarehouseChatConversations.FirstOrDefaultAsync(
            c =>
                c.WarehouseCode == DefaultWarehouseCode
                && (
                    (c.ParticipantAUsername == currentUsername && c.ParticipantBUsername == peer)
                    || (c.ParticipantAUsername == peer && c.ParticipantBUsername == currentUsername)
                ),
            ct
        );
        if (existing is not null)
            return existing.Slug;

        var manager = await db.UserRoles.AnyAsync(
            ur =>
                ur.UserId == user.Id && db.Roles.Any(r => r.Id == ur.RoleId && r.Name == SystemRoles.WarehouseManager),
            ct
        );
        var display = string.IsNullOrWhiteSpace(user.FullName) ? peer : user.FullName;
        var convo = new WarehouseChatConversation
        {
            Id = Guid.NewGuid(),
            WarehouseCode = DefaultWarehouseCode,
            Slug = Guid.NewGuid().ToString("N"),
            ParticipantAUsername = currentUsername,
            ParticipantBUsername = peer,
            ParticipantBName = display,
            ParticipantBRole = manager ? "Warehouse Manager" : "Warehouse Staff",
            Initials = ComputeInitials(display),
            LastSnippet = "",
            UpdatedAtUtc = DateTimeOffset.UtcNow,
        };
        db.WarehouseChatConversations.Add(convo);
        await db.SaveChangesAsync(ct);
        return convo.Slug;
    }

    private static string ComputeInitials(string name)
    {
        var chars = name.Split(' ', StringSplitOptions.RemoveEmptyEntries)
            .Select(w => char.ToUpperInvariant(w[0]))
            .Take(2)
            .ToArray();
        return chars.Length > 0 ? new string(chars) : "WH";
    }
}
