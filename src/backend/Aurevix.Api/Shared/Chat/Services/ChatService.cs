using System.Security.Cryptography;
using System.Text;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Shared.Chat.Contracts;
using Aurevix.Api.Shared.Chat.Models;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Shared.Chat.Services;

/// <summary>
/// Private one-to-one chat for all roles. Every method checks that the caller is an active user and a
/// participant, and returns nothing when that is not true.
/// </summary>
public sealed class ChatService(ApplicationDbContext db, TimeProvider timeProvider)
{
    private const int MaximumSaveAttempts = 3;
    private const string SupplierRole = SystemRoles.Supplier;

    public async Task<SharedChatContactPageDto> SearchContactsAsync(
        string userId,
        string? username,
        int page,
        int pageSize,
        string? role,
        CancellationToken cancellationToken
    )
    {
        if (!await IsActiveApplicationUserAsync(userId, cancellationToken))
            return new SharedChatContactPageDto([], page, pageSize, 0, false);
        var query = (username ?? string.Empty).Trim().TrimStart('@').Trim();

        var normalized = query.ToUpperInvariant();
        var eligibleUsers = ActiveDirectoryUsers().Where(user => user.Id != userId);
        if (role is not null)
            eligibleUsers = eligibleUsers.Where(user =>
                db.UserRoles.Any(link =>
                    link.UserId == user.Id
                    && db.Roles.Any(identityRole => identityRole.Id == link.RoleId && identityRole.Name == role)
                )
            );
        if (query.Length > 0)
            eligibleUsers = eligibleUsers.Where(user =>
                (user.NormalizedUserName != null && user.NormalizedUserName.Contains(normalized))
                || (user.FullName != null && user.FullName.ToUpper().Contains(normalized))
                || db.SupplierProfiles.Any(profile =>
                    profile.UserId == user.Id && profile.Company.ToUpper().Contains(normalized)
                )
            );

        var totalCount = await eligibleUsers.CountAsync(cancellationToken);
        var users = await eligibleUsers
            .OrderByDescending(user => user.NormalizedUserName == normalized)
            .ThenBy(user => user.NormalizedUserName)
            .ThenBy(user => user.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(user => new
            {
                user.Id,
                user.UserName,
                user.FullName,
                user.AccountSetup,
            })
            .ToListAsync(cancellationToken);
        var userIds = users.Select(user => user.Id).ToArray();
        var roleLabels = await GetRoleLabelsAsync(userIds, cancellationToken);
        var supplierNames = await GetSupplierDisplayNamesAsync(userIds, cancellationToken);
        var contacts = users
            .Select(user => new SharedChatContactDto(
                user.UserName!,
                user.UserName!,
                DisplayName(user.Id, user.UserName, user.FullName, supplierNames),
                roleLabels.GetValueOrDefault(user.Id, string.Empty),
                user.AccountSetup != AccountSetupState.Complete
            ))
            .ToArray();
        return new SharedChatContactPageDto(contacts, page, pageSize, totalCount, (long)page * pageSize < totalCount);
    }

    public async Task<IReadOnlyList<SharedChatConversationDto>> GetConversationsAsync(
        string userId,
        CancellationToken cancellationToken
    )
    {
        if (!await IsActiveApplicationUserAsync(userId, cancellationToken))
            return [];

        var participantRows = await db
            .ChatParticipants.AsNoTracking()
            .Where(item => item.UserId == userId)
            .Select(item => new
            {
                item.ConversationId,
                item.LastReadSequence,
                item.ClearedThroughSequence,
                item.Conversation.LastMessageSequence,
                item.Conversation.CreatedAtUtc,
                item.Conversation.LastMessageAtUtc,
            })
            .ToListAsync(cancellationToken);
        if (participantRows.Count == 0)
            return [];

        var conversationIds = participantRows.Select(item => item.ConversationId).ToArray();
        var peers = await db
            .ChatParticipants.AsNoTracking()
            .Where(item => conversationIds.Contains(item.ConversationId) && item.UserId != userId)
            .Select(item => new
            {
                item.ConversationId,
                item.UserId,
                item.User.UserName,
                item.User.FullName,
                item.User.AccountSetup,
                item.User.IsActive,
            })
            .ToListAsync(cancellationToken);
        var peerIds = peers.Select(peer => peer.UserId).Distinct().ToArray();
        var roleLabels = await GetRoleLabelsAsync(peerIds, cancellationToken);
        var supplierNames = await GetSupplierDisplayNamesAsync(peerIds, cancellationToken);
        var unread = await (
            from message in db.ChatMessages.AsNoTracking()
            join participant in db.ChatParticipants.AsNoTracking()
                on message.ConversationId equals participant.ConversationId
            where
                conversationIds.Contains(message.ConversationId)
                && participant.UserId == userId
                && message.Sequence > participant.LastReadSequence
                && message.Sequence > participant.ClearedThroughSequence
                && message.SenderUserId != userId
            group message by message.ConversationId into items
            select new { ConversationId = items.Key, Count = items.Count() }
        ).ToListAsync(cancellationToken);
        var latest = await (
            from message in db.ChatMessages.AsNoTracking()
            join maximum in db
                .ChatMessages.AsNoTracking()
                .Where(item => conversationIds.Contains(item.ConversationId))
                .GroupBy(item => item.ConversationId)
                .Select(items => new { ConversationId = items.Key, Sequence = items.Max(item => item.Sequence) })
                on new { message.ConversationId, message.Sequence } equals new
                {
                    maximum.ConversationId,
                    maximum.Sequence,
                }
            select new { message.ConversationId, message.Body }
        ).ToListAsync(cancellationToken);

        var peerByConversation = peers.ToDictionary(item => item.ConversationId);
        var unreadByConversation = unread.ToDictionary(item => item.ConversationId, item => item.Count);
        var previewByConversation = latest.ToDictionary(item => item.ConversationId, item => item.Body);
        // A retained direct thread can outlive its peer participant. Do not let
        // that incomplete thread prevent this user from loading valid chats.
        return participantRows
            .Where(item => peerByConversation.ContainsKey(item.ConversationId))
            .Select(item =>
            {
                var peer = peerByConversation[item.ConversationId];
                return new SharedChatConversationDto(
                    item.ConversationId,
                    peer.UserName!,
                    peer.UserName!,
                    DisplayName(peer.UserId, peer.UserName, peer.FullName, supplierNames),
                    roleLabels.GetValueOrDefault(peer.UserId, string.Empty),
                    unreadByConversation.GetValueOrDefault(item.ConversationId),
                    item.LastMessageSequence,
                    item.LastMessageSequence > item.ClearedThroughSequence
                        ? previewByConversation.GetValueOrDefault(item.ConversationId)
                        : null,
                    item.LastMessageSequence > item.ClearedThroughSequence ? item.LastMessageAtUtc : null,
                    peer.AccountSetup != AccountSetupState.Complete,
                    peer.IsActive,
                    item.ClearedThroughSequence
                );
            })
            .OrderByDescending(item =>
                item.LastMessageAtUtc ?? participantRows.Single(row => row.ConversationId == item.Id).CreatedAtUtc
            )
            .ToArray();
    }

    public async Task<(SharedChatConversationDto? Conversation, bool Created)> StartDirectConversationAsync(
        string userId,
        string contactUsername,
        CancellationToken cancellationToken
    )
    {
        if (
            string.IsNullOrWhiteSpace(contactUsername) || !await IsActiveApplicationUserAsync(userId, cancellationToken)
        )
            return (null, false);

        // Resolve the public contact reference server-side. Stored participants keep their Identity foreign keys.
        var normalizedUsername = contactUsername.Trim().TrimStart('@').Trim().ToUpperInvariant();
        var contactId = await ActiveDirectoryUsers()
            .Where(user => user.NormalizedUserName == normalizedUsername)
            .Select(user => user.Id)
            .SingleOrDefaultAsync(cancellationToken);
        if (contactId is null || contactId == userId)
            return (null, false);

        var key = CreateDirectConversationKey(userId, contactId);
        for (var attempt = 0; attempt < MaximumSaveAttempts; attempt++)
        {
            var existing = await FindConversationForUserAsync(key, userId, cancellationToken);
            if (existing is not null)
                return (existing, false);

            var now = timeProvider.GetUtcNow();
            var conversation = new ChatConversation
            {
                Id = Guid.NewGuid(),
                Type = "Direct",
                DirectConversationKey = key,
                CreatedAtUtc = now,
                Participants =
                [
                    new ChatParticipant { UserId = userId, JoinedAtUtc = now },
                    new ChatParticipant { UserId = contactId, JoinedAtUtc = now },
                ],
            };
            db.ChatConversations.Add(conversation);
            try
            {
                await db.SaveChangesAsync(cancellationToken);
                return (await FindConversationForUserAsync(key, userId, cancellationToken), true);
            }
            // Both users may open the same chat at the same moment. The unique conversation key lets only one
            // insert succeed, so the other request waits a little and then reads the existing conversation.
            catch (DbUpdateException) when (attempt < MaximumSaveAttempts - 1)
            {
                db.ChangeTracker.Clear();
                await Task.Delay(TimeSpan.FromMilliseconds(25 * (attempt + 1)), cancellationToken);
            }
            catch (DbUpdateException)
            {
                db.ChangeTracker.Clear();
                var racedConversation = await FindConversationForUserAsync(key, userId, cancellationToken);
                if (racedConversation is not null)
                    return (racedConversation, false);
                throw;
            }
        }
        throw new InvalidOperationException(
            "Could not create or retrieve the direct conversation after concurrent attempts."
        );
    }

    public async Task<SharedChatMessagePageDto?> GetMessagesAsync(
        string userId,
        Guid conversationId,
        long? afterSequence,
        long? beforeSequence,
        int pageSize,
        CancellationToken cancellationToken
    )
    {
        if (afterSequence < 0 || beforeSequence < 1 || (afterSequence.HasValue && beforeSequence.HasValue))
            throw new ArgumentOutOfRangeException(nameof(afterSequence));
        pageSize = Math.Clamp(pageSize, 1, ChatLimits.MaximumMessagePageSize);
        if (!await IsActiveApplicationUserAsync(userId, cancellationToken))
            return null;
        var clearedThrough = await db
            .ChatParticipants.AsNoTracking()
            .Where(item => item.ConversationId == conversationId && item.UserId == userId)
            .Select(item => (long?)item.ClearedThroughSequence)
            .SingleOrDefaultAsync(cancellationToken);
        if (clearedThrough is null)
            return null;

        // Messages up to the cleared position stay hidden for this user, even if an older page is requested.
        var query = db
            .ChatMessages.AsNoTracking()
            .Where(message => message.ConversationId == conversationId && message.Sequence > clearedThrough.Value);
        if (afterSequence.HasValue)
            query = query.Where(message => message.Sequence > afterSequence.Value);
        else if (beforeSequence.HasValue)
            query = query.Where(message => message.Sequence < beforeSequence.Value);

        // New messages are read forward from the last one the browser has. The first page and older pages are
        // read backward from the newest one. One extra row shows whether another page exists.
        var descending = !afterSequence.HasValue;
        var rows = await (
            descending
                ? query.OrderByDescending(message => message.Sequence)
                : query.OrderBy(message => message.Sequence)
        )
            .Take(pageSize + 1)
            .Select(message => new SharedChatMessageDto(
                message.Id,
                message.Sequence,
                message.SenderUserId == userId,
                message.Body,
                message.CreatedAtUtc,
                message.ClientMessageId
            ))
            .ToListAsync(cancellationToken);
        var hasMore = rows.Count > pageSize;
        if (hasMore)
            rows.RemoveAt(pageSize);
        if (descending)
            rows.Reverse();
        return new SharedChatMessagePageDto(
            rows,
            hasMore,
            hasMore && rows.Count > 0 ? rows[0].Sequence : null,
            clearedThrough.Value
        );
    }

    public async Task<(SharedChatMessageDto? Message, bool Created)> SendMessageAsync(
        string userId,
        Guid conversationId,
        Guid clientMessageId,
        string body,
        CancellationToken cancellationToken
    )
    {
        var text = body.Trim();
        if (clientMessageId == Guid.Empty || text.Length is < 1 or > ChatLimits.MaximumMessageLength)
            throw new ArgumentException("A message and a valid client message identifier are required.");
        if (
            !await IsActiveApplicationUserAsync(userId, cancellationToken)
            || !await IsParticipantAsync(conversationId, userId, cancellationToken)
        )
            return (null, false);
        var participantIds = await db
            .ChatParticipants.AsNoTracking()
            .Where(item => item.ConversationId == conversationId)
            .Select(item => item.UserId)
            .ToArrayAsync(cancellationToken);
        if (
            participantIds.Length != 2
            || await ActiveDirectoryUsers().CountAsync(user => participantIds.Contains(user.Id), cancellationToken) != 2
        )
            return (null, false);

        for (var attempt = 0; attempt < MaximumSaveAttempts; attempt++)
        {
            // The browser sends the same ID when it retries after a lost response. Return the saved message
            // instead of saving it twice.
            var existing = await db
                .ChatMessages.AsNoTracking()
                .SingleOrDefaultAsync(
                    message =>
                        message.ConversationId == conversationId
                        && message.SenderUserId == userId
                        && message.ClientMessageId == clientMessageId,
                    cancellationToken
                );
            if (existing is not null)
            {
                if (!string.Equals(existing.Body, text, StringComparison.Ordinal))
                    throw new InvalidOperationException(
                        "The client message identifier was already used for a different message."
                    );
                return (ToDto(existing, userId), false);
            }

            await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
            var conversation = await db.ChatConversations.SingleOrDefaultAsync(
                item => item.Id == conversationId,
                cancellationToken
            );
            if (conversation is null || !await IsParticipantAsync(conversationId, userId, cancellationToken))
                return (null, false);

            conversation.LastMessageSequence++;
            var now = timeProvider.GetUtcNow();
            conversation.LastMessageAtUtc = now;
            var message = new ChatMessage
            {
                Id = Guid.NewGuid(),
                ConversationId = conversationId,
                Sequence = conversation.LastMessageSequence,
                SenderUserId = userId,
                Body = text,
                CreatedAtUtc = now,
                ClientMessageId = clientMessageId,
            };
            db.ChatMessages.Add(message);
            try
            {
                await db.SaveChangesAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);
                return (ToDto(message, userId), true);
            }
            // Another message took this sequence number first. Try again with the next number.
            catch (DbUpdateConcurrencyException)
            {
                await transaction.RollbackAsync(cancellationToken);
                db.ChangeTracker.Clear();
            }
        }

        throw new InvalidOperationException(
            "The conversation changed repeatedly. Retry the message using the same client identifier."
        );
    }

    public async Task<bool> MarkReadAsync(
        string userId,
        Guid conversationId,
        long throughSequence,
        CancellationToken cancellationToken
    )
    {
        if (!await IsActiveApplicationUserAsync(userId, cancellationToken))
            return false;
        var participant = await db
            .ChatParticipants.AsNoTracking()
            .Where(item => item.ConversationId == conversationId && item.UserId == userId)
            .Select(item => new { item.Conversation.LastMessageSequence })
            .SingleOrDefaultAsync(cancellationToken);
        if (participant is null)
            return false;
        if (throughSequence < 0 || throughSequence > participant.LastMessageSequence)
            throw new ArgumentOutOfRangeException(nameof(throughSequence));
        // An older read acknowledgement from another browser must never move the cursor backwards.
        await db
            .ChatParticipants.Where(item =>
                item.ConversationId == conversationId
                && item.UserId == userId
                && item.LastReadSequence < throughSequence
            )
            .ExecuteUpdateAsync(
                setters => setters.SetProperty(item => item.LastReadSequence, throughSequence),
                cancellationToken
            );
        return true;
    }

    // Clearing hides history for this participant only. No conversation or message row is deleted.
    public async Task<SharedChatClearResult?> ClearConversationAsync(
        string userId,
        Guid conversationId,
        CancellationToken cancellationToken
    )
    {
        if (!await IsActiveApplicationUserAsync(userId, cancellationToken))
            return null;
        var through = await db
            .ChatParticipants.AsNoTracking()
            .Where(item => item.ConversationId == conversationId && item.UserId == userId)
            .Select(item => (long?)item.Conversation.LastMessageSequence)
            .SingleOrDefaultAsync(cancellationToken);
        if (through is null)
            return null;
        var cursor = through.Value;
        await db
            .ChatParticipants.Where(item => item.ConversationId == conversationId && item.UserId == userId)
            .ExecuteUpdateAsync(
                setters =>
                    setters
                        .SetProperty(
                            item => item.ClearedThroughSequence,
                            item => item.ClearedThroughSequence < cursor ? cursor : item.ClearedThroughSequence
                        )
                        .SetProperty(
                            item => item.LastReadSequence,
                            item => item.LastReadSequence < cursor ? cursor : item.LastReadSequence
                        ),
                cancellationToken
            );
        var cleared = await db
            .ChatParticipants.AsNoTracking()
            .Where(item => item.ConversationId == conversationId && item.UserId == userId)
            .Select(item => (long?)item.ClearedThroughSequence)
            .SingleOrDefaultAsync(cancellationToken);
        return cleared is null ? null : new SharedChatClearResult(cleared.Value);
    }

    // A newly provisioned, active account is discoverable immediately, even before first login.
    // Only an authenticated caller with completed setup may read or write its own chats.
    private IQueryable<ApplicationUser> ActiveDirectoryUsers() =>
        db.Users.Where(user =>
            user.IsActive
            && user.UserName != null
            && user.UserName != ""
            && user.NormalizedUserName != null
            && db.UserRoles.Any(link => link.UserId == user.Id)
        );

    private Task<bool> IsActiveApplicationUserAsync(string userId, CancellationToken cancellationToken) =>
        ActiveDirectoryUsers()
            .AnyAsync(user => user.Id == userId && user.AccountSetup == AccountSetupState.Complete, cancellationToken);

    private async Task<Dictionary<string, string>> GetRoleLabelsAsync(
        string[] userIds,
        CancellationToken cancellationToken
    )
    {
        if (userIds.Length == 0)
            return [];
        var rows = await (
            from link in db.UserRoles.AsNoTracking()
            join role in db.Roles.AsNoTracking() on link.RoleId equals role.Id
            where userIds.Contains(link.UserId) && role.Name != null
            orderby role.Name
            select new { link.UserId, role.Name }
        ).ToListAsync(cancellationToken);
        return rows.GroupBy(row => row.UserId)
            .ToDictionary(group => group.Key, group => string.Join(", ", group.Select(row => row.Name).Distinct()));
    }

    private async Task<Dictionary<string, string>> GetSupplierDisplayNamesAsync(
        string[] userIds,
        CancellationToken cancellationToken
    )
    {
        if (userIds.Length == 0)
            return [];
        var rows = await (
            from profile in db.SupplierProfiles.AsNoTracking()
            join link in db.UserRoles.AsNoTracking() on profile.UserId equals link.UserId
            join role in db.Roles.AsNoTracking() on link.RoleId equals role.Id
            where userIds.Contains(profile.UserId) && role.Name == SupplierRole
            select new { profile.UserId, profile.Company }
        ).ToListAsync(cancellationToken);
        return rows.Where(row => !string.IsNullOrWhiteSpace(row.Company))
            .GroupBy(row => row.UserId)
            .ToDictionary(group => group.Key, group => group.First().Company.Trim());
    }

    private static string DisplayName(
        string userId,
        string? username,
        string? fullName,
        IReadOnlyDictionary<string, string> supplierNames
    ) =>
        supplierNames.TryGetValue(userId, out var company) ? company
        : string.IsNullOrWhiteSpace(fullName) ? username!
        : fullName;

    private Task<bool> IsParticipantAsync(Guid conversationId, string userId, CancellationToken cancellationToken) =>
        db
            .ChatParticipants.AsNoTracking()
            .AnyAsync(item => item.ConversationId == conversationId && item.UserId == userId, cancellationToken);

    private async Task<SharedChatConversationDto?> FindConversationForUserAsync(
        string key,
        string userId,
        CancellationToken cancellationToken
    )
    {
        var row = await db
            .ChatParticipants.AsNoTracking()
            .Where(item => item.UserId == userId && item.Conversation.DirectConversationKey == key)
            .Select(item => new
            {
                item.ConversationId,
                ContactId = item
                    .Conversation.Participants.Where(peer => peer.UserId != userId)
                    .Select(peer => peer.UserId)
                    .First(),
                Username = item
                    .Conversation.Participants.Where(peer => peer.UserId != userId)
                    .Select(peer => peer.User.UserName!)
                    .First(),
                FullName = item
                    .Conversation.Participants.Where(peer => peer.UserId != userId)
                    .Select(peer => peer.User.FullName)
                    .First(),
                SetupPending = item
                    .Conversation.Participants.Where(peer => peer.UserId != userId)
                    .Select(peer => peer.User.AccountSetup != AccountSetupState.Complete)
                    .First(),
                ContactActive = item
                    .Conversation.Participants.Where(peer => peer.UserId != userId)
                    .Select(peer => peer.User.IsActive)
                    .First(),
                UnreadCount = item.Conversation.Messages.Count(message =>
                    message.Sequence > item.LastReadSequence
                    && message.Sequence > item.ClearedThroughSequence
                    && message.SenderUserId != userId
                ),
                item.Conversation.LastMessageSequence,
                item.ClearedThroughSequence,
                LastMessagePreview = item
                    .Conversation.Messages.Where(message => message.Sequence > item.ClearedThroughSequence)
                    .OrderByDescending(message => message.Sequence)
                    .Select(message => message.Body)
                    .FirstOrDefault(),
                item.Conversation.LastMessageAtUtc,
            })
            .SingleOrDefaultAsync(cancellationToken);
        if (row is null)
            return null;
        var roleLabels = await GetRoleLabelsAsync([row.ContactId], cancellationToken);
        var supplierNames = await GetSupplierDisplayNamesAsync([row.ContactId], cancellationToken);
        return new SharedChatConversationDto(
            row.ConversationId,
            row.Username,
            row.Username,
            DisplayName(row.ContactId, row.Username, row.FullName, supplierNames),
            roleLabels.GetValueOrDefault(row.ContactId, string.Empty),
            row.UnreadCount,
            row.LastMessageSequence,
            row.LastMessagePreview,
            row.LastMessageSequence > row.ClearedThroughSequence ? row.LastMessageAtUtc : null,
            row.SetupPending,
            row.ContactActive,
            row.ClearedThroughSequence
        );
    }

    // The two IDs are sorted first, so both users get the same key whoever starts the chat.
    private static string CreateDirectConversationKey(string firstUserId, string secondUserId)
    {
        var first = string.CompareOrdinal(firstUserId, secondUserId) <= 0 ? firstUserId : secondUserId;
        var second = first == firstUserId ? secondUserId : firstUserId;
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes($"{first}\n{second}")));
    }

    private static SharedChatMessageDto ToDto(ChatMessage message, string userId) =>
        new(
            message.Id,
            message.Sequence,
            message.SenderUserId == userId,
            message.Body,
            message.CreatedAtUtc,
            message.ClientMessageId
        );
}
