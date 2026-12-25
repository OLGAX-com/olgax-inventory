using System.Net.Mail;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Shared.Email;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Purchasing.Notifications;

/// <summary>
/// Sends the email requests saved in the outbox table. EmailOutboxDeliveryWorker calls it in the background,
/// so a user never waits for the mail server.
/// </summary>
public sealed class EmailOutboxDeliveryService(
    ApplicationDbContext database,
    IAurevixEmailSender sender,
    TimeProvider clock,
    ILogger<EmailOutboxDeliveryService> logger
)
{
    public const int MaximumAttempts = 5;
    private const int BatchSize = 20;

    // A worker owns a claimed message for this long. If the API stops while sending, another worker
    // can take the message after the lease ends.
    private static readonly TimeSpan LeaseDuration = TimeSpan.FromMinutes(2);

    /// <summary>The wait after each failed attempt. It grows, so a mail server with problems is not overloaded.</summary>
    public static TimeSpan RetryDelay(int attempt) =>
        attempt switch
        {
            1 => TimeSpan.FromMinutes(1),
            2 => TimeSpan.FromMinutes(5),
            3 => TimeSpan.FromMinutes(15),
            4 => TimeSpan.FromHours(1),
            // Used only if MaximumAttempts is increased.
            _ => TimeSpan.FromHours(6),
        };

    /// <summary>Sends the messages that are due now and returns how many were sent.</summary>
    public async Task<int> DispatchDueAsync(CancellationToken cancellationToken)
    {
        var sent = 0;
        foreach (var candidate in await FindDueMessagesAsync(cancellationToken))
        {
            cancellationToken.ThrowIfCancellationRequested();
            if (!await TryClaimAsync(candidate, cancellationToken))
                continue;

            var message = await database
                .EmailOutboxMessages.AsNoTracking()
                .SingleAsync(item => item.Id == candidate.Id, cancellationToken);
            if (await DeliverAsync(message, cancellationToken))
                sent++;
        }
        return sent;
    }

    // Due means: waiting and its retry time has come, or claimed by a worker that stopped before finishing.
    private async Task<EmailOutboxMessage[]> FindDueMessagesAsync(CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow().ToUniversalTime();
        if (database.Database.IsNpgsql())
        {
            var pending = await database
                .EmailOutboxMessages.AsNoTracking()
                .Where(item => item.DeliveryStatus == EmailOutboxStatus.Pending && item.NextAttemptAtUtc <= now)
                .OrderBy(item => item.NextAttemptAtUtc)
                .Take(BatchSize)
                .ToListAsync(cancellationToken);
            var expired = await database
                .EmailOutboxMessages.AsNoTracking()
                .Where(item =>
                    item.DeliveryStatus == EmailOutboxStatus.Processing
                    && item.LeaseExpiresAtUtc.HasValue
                    && item.LeaseExpiresAtUtc.Value <= now
                )
                .OrderBy(item => item.LeaseExpiresAtUtc)
                .Take(BatchSize - pending.Count)
                .ToListAsync(cancellationToken);
            return [.. pending, .. expired];
        }

        // The tests use SQLite, which cannot compare DateTimeOffset values in a query, so filter in memory.
        var candidates = await database
            .EmailOutboxMessages.AsNoTracking()
            .Where(item =>
                item.DeliveryStatus == EmailOutboxStatus.Pending || item.DeliveryStatus == EmailOutboxStatus.Processing
            )
            .Take(500)
            .ToListAsync(cancellationToken);
        return candidates
            .Where(item =>
                item.DeliveryStatus == EmailOutboxStatus.Pending && item.NextAttemptAtUtc <= now
                || item.DeliveryStatus == EmailOutboxStatus.Processing
                    && item.LeaseExpiresAtUtc.HasValue
                    && item.LeaseExpiresAtUtc.Value <= now
            )
            .Take(BatchSize)
            .ToArray();
    }

    // The Version check lets only one worker change the row, so two API instances cannot send the same email.
    private async Task<bool> TryClaimAsync(EmailOutboxMessage candidate, CancellationToken cancellationToken)
    {
        var leaseExpiresAt = clock.GetUtcNow().ToUniversalTime().Add(LeaseDuration);
        var claimedRows = await database
            .EmailOutboxMessages.Where(item =>
                item.Id == candidate.Id
                && item.Version == candidate.Version
                && item.DeliveryStatus == candidate.DeliveryStatus
            )
            .ExecuteUpdateAsync(
                setters =>
                    setters
                        .SetProperty(item => item.DeliveryStatus, EmailOutboxStatus.Processing)
                        .SetProperty(item => item.LeaseExpiresAtUtc, leaseExpiresAt)
                        .SetProperty(item => item.AttemptCount, item => item.AttemptCount + 1)
                        .SetProperty(item => item.Version, item => item.Version + 1),
                cancellationToken
            );
        return claimedRows > 0;
    }

    private async Task<bool> DeliverAsync(EmailOutboxMessage message, CancellationToken cancellationToken)
    {
        var recipient = await ResolveRecipientAsync(message, cancellationToken);
        if (recipient is null)
        {
            await CompleteAsync(
                message,
                EmailOutboxStatus.Suppressed,
                clock.GetUtcNow().ToUniversalTime(),
                null,
                cancellationToken
            );
            return false;
        }

        var content = PurchasingEmailTemplateBuilder.Build(message);
        try
        {
            await sender.SendMimeAsync(
                recipient.Email,
                recipient.Name,
                content.Subject,
                content.HtmlBody,
                content.TextBody,
                cancellationToken
            );
            await CompleteAsync(
                message,
                EmailOutboxStatus.Sent,
                clock.GetUtcNow().ToUniversalTime(),
                null,
                cancellationToken
            );
            return true;
        }
        catch (EmailDeliveryException failure) when (!cancellationToken.IsCancellationRequested)
        {
            // Retry only temporary problems. A wrong address, for example, will fail every time.
            var retry = failure.IsTransient && message.AttemptCount < MaximumAttempts;
            var status = retry ? EmailOutboxStatus.Pending : EmailOutboxStatus.Failed;
            await CompleteAsync(
                message,
                status,
                clock.GetUtcNow().ToUniversalTime(),
                failure.FailureCode,
                cancellationToken,
                retry ? RetryDelay(message.AttemptCount) : null
            );
            logger.LogWarning(
                "Purchasing email delivery failed for {EventType} (Failure={FailureCode}, Retry={Retry}).",
                message.EventType,
                failure.FailureCode,
                retry
            );
            return false;
        }
    }

    // The account, role and preference are checked again here, because they may have changed after the
    // request was saved. A user who was deactivated or opted out must not receive the email.
    private async Task<ResolvedRecipient?> ResolveRecipientAsync(
        EmailOutboxMessage message,
        CancellationToken cancellationToken
    )
    {
        var user = await database
            .Users.AsNoTracking()
            .SingleOrDefaultAsync(
                item =>
                    item.Id == message.RecipientUserId
                    && item.IsActive
                    && item.EmailConfirmed
                    && item.AccountSetup == AccountSetupState.Complete,
                cancellationToken
            );
        if (
            user is null
            || string.IsNullOrWhiteSpace(user.Email)
            || !MailAddress.TryCreate(user.Email, out var address)
            || !string.Equals(address.Address, user.Email, StringComparison.OrdinalIgnoreCase)
        )
            return null;

        var roleName = message.RecipientRole switch
        {
            EmailRecipientRole.PurchasingManager => PurchasingRoles.PurchasingManager,
            EmailRecipientRole.Supplier => PurchasingRoles.Supplier,
            _ => string.Empty,
        };
        var hasRole =
            roleName.Length > 0
            && await (
                from userRole in database.UserRoles
                join role in database.Roles on userRole.RoleId equals role.Id
                where userRole.UserId == user.Id && role.Name == roleName
                select userRole.UserId
            ).AnyAsync(cancellationToken);
        if (!hasRole || !await IsPreferenceEnabledAsync(message, cancellationToken))
            return null;

        return new ResolvedRecipient(user.Email, user.FullName ?? user.UserName ?? "AUREVIX user");
    }

    private async Task<bool> IsPreferenceEnabledAsync(EmailOutboxMessage message, CancellationToken cancellationToken)
    {
        if (message.RecipientRole == EmailRecipientRole.Supplier)
        {
            if (message.Preference != EmailNotificationPreference.SupplierNotifications)
                return false;
            return await database
                .SupplierProfiles.AsNoTracking()
                .Where(profile => profile.UserId == message.RecipientUserId)
                .Select(profile => (bool?)profile.Notifications)
                .SingleOrDefaultAsync(cancellationToken)
                ?? true;
        }

        var preference = await database
            .PurchasingUserPreferences.AsNoTracking()
            .SingleOrDefaultAsync(item => item.UserId == message.RecipientUserId, cancellationToken);
        if (preference is null)
            return false;
        return message.Preference switch
        {
            EmailNotificationPreference.SupplierResponses => preference.NotifyOnSupplierResponses,
            EmailNotificationPreference.DeliveryUpdates => preference.NotifyOnDeliveryUpdates,
            EmailNotificationPreference.InvoiceUpdates => preference.NotifyOnInvoiceUpdates,
            _ => false,
        };
    }

    private async Task CompleteAsync(
        EmailOutboxMessage message,
        EmailOutboxStatus status,
        DateTimeOffset now,
        string? failureCode,
        CancellationToken cancellationToken,
        TimeSpan? retryDelay = null
    )
    {
        var existing = database
            .ChangeTracker.Entries<EmailOutboxMessage>()
            .SingleOrDefault(entry => entry.Entity.Id == message.Id);
        if (existing is not null)
            await existing.ReloadAsync(cancellationToken);
        var tracked = existing?.Entity
            ?? await database.EmailOutboxMessages.SingleAsync(item => item.Id == message.Id, cancellationToken);
        tracked.DeliveryStatus = status;
        tracked.LeaseExpiresAtUtc = null;
        tracked.LastFailureCode = failureCode;
        tracked.NextAttemptAtUtc = retryDelay.HasValue ? now.Add(retryDelay.Value) : now;
        if (status == EmailOutboxStatus.Sent)
            tracked.SentAtUtc = now;
        if (status == EmailOutboxStatus.Failed)
            tracked.FailedAtUtc = now;
        tracked.Version++;
        await database.SaveChangesAsync(cancellationToken);
    }

    private sealed record ResolvedRecipient(string Email, string Name);
}
