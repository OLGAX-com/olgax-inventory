using System.Net.Mail;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Purchasing.Preferences;
using Aurevix.Api.Modules.Supplier;
using Aurevix.Api.Shared.Email;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Purchasing.Notifications;

public sealed class PurchasingEmailOutboxService(ApplicationDbContext database, TimeProvider clock)
{
    public async Task EnqueuePurchasingManagerAsync(SupplierEvent supplierEvent,
        EmailNotificationPreference preference, PurchasingEmailEventType eventType, CancellationToken cancellationToken)
    {
        if (supplierEvent.BuyerId is null) return;

        var recipient = await (
            from user in database.Users
            join settings in database.PurchasingUserPreferences on user.Id equals settings.UserId
            where user.Id == supplierEvent.BuyerId && user.IsActive && user.EmailConfirmed
                && user.AccountSetup == AccountSetupState.Complete
                && user.Email != null && user.Email != ""
                && database.UserRoles.Any(userRole => userRole.UserId == user.Id
                    && database.Roles.Any(role => role.Id == userRole.RoleId && role.Name == "PurchasingManager"))
            select new
            {
                user.Id,
                settings.NotifyOnSupplierResponses,
                settings.NotifyOnDeliveryUpdates,
                settings.NotifyOnInvoiceUpdates
            }).AsNoTracking().SingleOrDefaultAsync(cancellationToken);

        if (recipient is null) return;
        var enabled = preference switch
        {
            EmailNotificationPreference.SupplierResponses => recipient.NotifyOnSupplierResponses,
            EmailNotificationPreference.DeliveryUpdates => recipient.NotifyOnDeliveryUpdates,
            EmailNotificationPreference.InvoiceUpdates => recipient.NotifyOnInvoiceUpdates,
            _ => false
        };
        if (!enabled) return;

        await AddMessageAsync(supplierEvent, recipient.Id, EmailRecipientRole.PurchasingManager,
            preference, eventType, cancellationToken);
    }

    public async Task EnqueueSupplierAsync(SupplierEvent supplierEvent, PurchasingEmailEventType eventType,
        CancellationToken cancellationToken)
    {
        var recipient = await (
            from user in database.Users
            join userRole in database.UserRoles on user.Id equals userRole.UserId
            join role in database.Roles on userRole.RoleId equals role.Id
            join profile in database.SupplierProfiles on user.Id equals profile.UserId into profiles
            from profile in profiles.DefaultIfEmpty()
            where user.Id == supplierEvent.SupplierId && role.Name == "Supplier"
                && user.IsActive && user.EmailConfirmed && user.AccountSetup == AccountSetupState.Complete
                && user.Email != null && user.Email != ""
                && (profile == null || profile.Notifications)
            select user.Id).AsNoTracking().SingleOrDefaultAsync(cancellationToken);

        if (recipient is null) return;

        await AddMessageAsync(supplierEvent, recipient, EmailRecipientRole.Supplier,
            EmailNotificationPreference.SupplierNotifications, eventType, cancellationToken);
    }

    private async Task AddMessageAsync(SupplierEvent supplierEvent, string recipientUserId,
        EmailRecipientRole recipientRole, EmailNotificationPreference preference,
        PurchasingEmailEventType eventType, CancellationToken cancellationToken)
    {
        if (database.ChangeTracker.Entries<EmailOutboxMessage>().Any(entry =>
                entry.Entity.SupplierEventId == supplierEvent.Id && entry.Entity.RecipientUserId == recipientUserId)
            || await database.EmailOutboxMessages.AsNoTracking().AnyAsync(item =>
                item.SupplierEventId == supplierEvent.Id && item.RecipientUserId == recipientUserId,
                cancellationToken))
            return;

        database.EmailOutboxMessages.Add(new EmailOutboxMessage
        {
            Id = Guid.NewGuid(),
            SupplierEventId = supplierEvent.Id,
            RecipientUserId = recipientUserId,
            RecipientRole = recipientRole,
            Preference = preference,
            EventType = eventType,
            Reference = supplierEvent.Reference,
            Status = supplierEvent.Status,
            OccurredAtUtc = supplierEvent.At.ToUniversalTime(),
            DeliveryStatus = EmailOutboxStatus.Pending,
            NextAttemptAtUtc = clock.GetUtcNow().ToUniversalTime()
        });
    }
}

public sealed class EmailOutboxDeliveryService(
    ApplicationDbContext database,
    IAurevixEmailSender sender,
    TimeProvider clock,
    ILogger<EmailOutboxDeliveryService> logger)
{
    private const int BatchSize = 20;
    private const int MaximumAttempts = 5;
    private static readonly TimeSpan LeaseDuration = TimeSpan.FromMinutes(2);

    public async Task<int> DispatchDueAsync(CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow().ToUniversalTime();
        EmailOutboxMessage[] due;
        if (database.Database.IsNpgsql())
        {
            var pending = await database.EmailOutboxMessages.AsNoTracking()
                .Where(item => item.DeliveryStatus == EmailOutboxStatus.Pending && item.NextAttemptAtUtc <= now)
                .OrderBy(item => item.NextAttemptAtUtc)
                .Take(BatchSize)
                .ToListAsync(cancellationToken);
            var expired = await database.EmailOutboxMessages.AsNoTracking()
                .Where(item => item.DeliveryStatus == EmailOutboxStatus.Processing
                    && item.LeaseExpiresAtUtc.HasValue && item.LeaseExpiresAtUtc.Value <= now)
                .OrderBy(item => item.LeaseExpiresAtUtc)
                .Take(BatchSize - pending.Count)
                .ToListAsync(cancellationToken);
            due = [.. pending, .. expired];
        }
        else
        {
            var candidates = await database.EmailOutboxMessages.AsNoTracking()
                .Where(item => item.DeliveryStatus == EmailOutboxStatus.Pending
                    || item.DeliveryStatus == EmailOutboxStatus.Processing)
                .Take(500)
                .ToListAsync(cancellationToken);
            due = candidates.Where(item =>
                    item.DeliveryStatus == EmailOutboxStatus.Pending && item.NextAttemptAtUtc <= now
                    || item.DeliveryStatus == EmailOutboxStatus.Processing
                        && item.LeaseExpiresAtUtc.HasValue && item.LeaseExpiresAtUtc.Value <= now)
                .Take(BatchSize)
                .ToArray();
        }

        var sent = 0;
        foreach (var candidate in due)
        {
            cancellationToken.ThrowIfCancellationRequested();
            var claimTime = clock.GetUtcNow().ToUniversalTime();
            var claimed = await database.EmailOutboxMessages
                .Where(item => item.Id == candidate.Id && item.Version == candidate.Version
                    && item.DeliveryStatus == candidate.DeliveryStatus)
                .ExecuteUpdateAsync(setters => setters
                    .SetProperty(item => item.DeliveryStatus, EmailOutboxStatus.Processing)
                    .SetProperty(item => item.LeaseExpiresAtUtc, claimTime.Add(LeaseDuration))
                    .SetProperty(item => item.AttemptCount, item => item.AttemptCount + 1)
                    .SetProperty(item => item.Version, item => item.Version + 1),
                    cancellationToken);
            if (claimed == 0) continue;

            var message = await database.EmailOutboxMessages.AsNoTracking()
                .SingleAsync(item => item.Id == candidate.Id, cancellationToken);
            var recipient = await ResolveRecipientAsync(message, cancellationToken);
            if (recipient is null)
            {
                await CompleteAsync(message, EmailOutboxStatus.Suppressed, claimTime, null, cancellationToken);
                continue;
            }

            var content = PurchasingEmailTemplateBuilder.Build(message);
            try
            {
                await sender.SendMimeAsync(recipient.Email, recipient.Name, content.Subject,
                    content.HtmlBody, content.TextBody, cancellationToken);
                await CompleteAsync(message, EmailOutboxStatus.Sent, clock.GetUtcNow().ToUniversalTime(),
                    null, cancellationToken);
                sent++;
            }
            catch (EmailDeliveryException failure) when (!cancellationToken.IsCancellationRequested)
            {
                var retry = failure.IsTransient && message.AttemptCount < MaximumAttempts;
                var status = retry ? EmailOutboxStatus.Pending : EmailOutboxStatus.Failed;
                var failedAt = clock.GetUtcNow().ToUniversalTime();
                await CompleteAsync(message, status, failedAt, failure.FailureCode, cancellationToken,
                    retry ? RetryDelay(message.AttemptCount) : null);
                logger.LogWarning(
                    "Purchasing email delivery failed for {EventType} (Failure={FailureCode}, Retry={Retry}).",
                    message.EventType, failure.FailureCode, retry);
            }
        }

        return sent;
    }

    private async Task<ResolvedRecipient?> ResolveRecipientAsync(EmailOutboxMessage message,
        CancellationToken cancellationToken)
    {
        var user = await database.Users.AsNoTracking()
            .SingleOrDefaultAsync(item => item.Id == message.RecipientUserId && item.IsActive
                && item.EmailConfirmed && item.AccountSetup == AccountSetupState.Complete,
                cancellationToken);
        if (user is null || string.IsNullOrWhiteSpace(user.Email)
            || !MailAddress.TryCreate(user.Email, out var address)
            || !string.Equals(address.Address, user.Email, StringComparison.OrdinalIgnoreCase))
            return null;

        var roleName = message.RecipientRole switch
        {
            EmailRecipientRole.PurchasingManager => "PurchasingManager",
            EmailRecipientRole.Supplier => "Supplier",
            _ => string.Empty
        };
        var hasRole = roleName.Length > 0 && await (
            from userRole in database.UserRoles
            join role in database.Roles on userRole.RoleId equals role.Id
            where userRole.UserId == user.Id && role.Name == roleName
            select userRole.UserId).AnyAsync(cancellationToken);
        if (!hasRole || !await IsPreferenceEnabledAsync(message, cancellationToken))
            return null;

        return new ResolvedRecipient(user.Email, user.FullName ?? user.UserName ?? "AUREVIX user");
    }

    private async Task<bool> IsPreferenceEnabledAsync(EmailOutboxMessage message,
        CancellationToken cancellationToken)
    {
        if (message.RecipientRole == EmailRecipientRole.Supplier)
        {
            if (message.Preference != EmailNotificationPreference.SupplierNotifications) return false;
            return await database.SupplierProfiles.AsNoTracking()
                .Where(profile => profile.UserId == message.RecipientUserId)
                .Select(profile => (bool?)profile.Notifications)
                .SingleOrDefaultAsync(cancellationToken) ?? true;
        }

        var preference = await database.PurchasingUserPreferences.AsNoTracking()
            .SingleOrDefaultAsync(item => item.UserId == message.RecipientUserId, cancellationToken);
        if (preference is null) return false;
        return message.Preference switch
        {
            EmailNotificationPreference.SupplierResponses => preference.NotifyOnSupplierResponses,
            EmailNotificationPreference.DeliveryUpdates => preference.NotifyOnDeliveryUpdates,
            EmailNotificationPreference.InvoiceUpdates => preference.NotifyOnInvoiceUpdates,
            _ => false
        };
    }

    private async Task CompleteAsync(EmailOutboxMessage message, EmailOutboxStatus status,
        DateTimeOffset now, string? failureCode, CancellationToken cancellationToken,
        TimeSpan? retryDelay = null)
    {
        var existing = database.ChangeTracker.Entries<EmailOutboxMessage>()
            .SingleOrDefault(entry => entry.Entity.Id == message.Id);
        if (existing is not null) await existing.ReloadAsync(cancellationToken);
        var tracked = existing?.Entity ?? await database.EmailOutboxMessages.SingleAsync(
            item => item.Id == message.Id, cancellationToken);
        tracked.DeliveryStatus = status;
        tracked.LeaseExpiresAtUtc = null;
        tracked.LastFailureCode = failureCode;
        tracked.NextAttemptAtUtc = retryDelay.HasValue ? now.Add(retryDelay.Value) : now;
        if (status == EmailOutboxStatus.Sent) tracked.SentAtUtc = now;
        if (status == EmailOutboxStatus.Failed) tracked.FailedAtUtc = now;
        tracked.Version++;
        await database.SaveChangesAsync(cancellationToken);
    }

    private static TimeSpan RetryDelay(int attempt) => attempt switch
    {
        1 => TimeSpan.FromMinutes(1),
        2 => TimeSpan.FromMinutes(5),
        3 => TimeSpan.FromMinutes(15),
        4 => TimeSpan.FromHours(1),
        _ => TimeSpan.FromHours(6)
    };

    private sealed record ResolvedRecipient(string Email, string Name);
}
