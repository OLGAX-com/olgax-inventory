using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Supplier;
using Aurevix.Api.Shared.Email;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Purchasing.Notifications;

/// <summary>
/// Adds email requests to the outbox table. It never sends email and never saves by itself: the caller saves
/// the request together with the order change, so an SMTP failure cannot undo the business transaction.
/// </summary>
public sealed class PurchasingEmailOutboxService(ApplicationDbContext database, TimeProvider clock)
{
    public async Task EnqueuePurchasingManagerAsync(
        SupplierEvent supplierEvent,
        EmailNotificationPreference preference,
        PurchasingEmailEventType eventType,
        CancellationToken cancellationToken
    )
    {
        if (supplierEvent.BuyerId is null)
            return;

        var recipient = await (
            from user in database.Users
            join settings in database.PurchasingUserPreferences on user.Id equals settings.UserId
            where
                user.Id == supplierEvent.BuyerId
                && user.IsActive
                && user.EmailConfirmed
                && user.AccountSetup == AccountSetupState.Complete
                && user.Email != null
                && user.Email != ""
                && database.UserRoles.Any(userRole =>
                    userRole.UserId == user.Id
                    && database.Roles.Any(role =>
                        role.Id == userRole.RoleId && role.Name == PurchasingRoles.PurchasingManager
                    )
                )
            select new
            {
                user.Id,
                settings.NotifyOnSupplierResponses,
                settings.NotifyOnDeliveryUpdates,
                settings.NotifyOnInvoiceUpdates,
            }
        )
            .AsNoTracking()
            .SingleOrDefaultAsync(cancellationToken);

        if (recipient is null)
            return;
        // Email is sent only when the user turned on this type of notification in Settings.
        var enabled = preference switch
        {
            EmailNotificationPreference.SupplierResponses => recipient.NotifyOnSupplierResponses,
            EmailNotificationPreference.DeliveryUpdates => recipient.NotifyOnDeliveryUpdates,
            EmailNotificationPreference.InvoiceUpdates => recipient.NotifyOnInvoiceUpdates,
            _ => false,
        };
        if (!enabled)
            return;

        await AddMessageAsync(
            supplierEvent,
            recipient.Id,
            EmailRecipientRole.PurchasingManager,
            preference,
            eventType,
            cancellationToken
        );
    }

    public async Task EnqueueSupplierAsync(
        SupplierEvent supplierEvent,
        PurchasingEmailEventType eventType,
        CancellationToken cancellationToken
    )
    {
        var recipient = await (
            from user in database.Users
            join userRole in database.UserRoles on user.Id equals userRole.UserId
            join role in database.Roles on userRole.RoleId equals role.Id
            join profile in database.SupplierProfiles on user.Id equals profile.UserId into profiles
            from profile in profiles.DefaultIfEmpty()
            where
                user.Id == supplierEvent.SupplierId
                && role.Name == PurchasingRoles.Supplier
                && user.IsActive
                && user.EmailConfirmed
                && user.AccountSetup == AccountSetupState.Complete
                && user.Email != null
                && user.Email != ""
                && (profile == null || profile.Notifications)
            select user.Id
        )
            .AsNoTracking()
            .SingleOrDefaultAsync(cancellationToken);

        if (recipient is null)
            return;

        await AddMessageAsync(
            supplierEvent,
            recipient,
            EmailRecipientRole.Supplier,
            EmailNotificationPreference.SupplierNotifications,
            eventType,
            cancellationToken
        );
    }

    private async Task AddMessageAsync(
        SupplierEvent supplierEvent,
        string recipientUserId,
        EmailRecipientRole recipientRole,
        EmailNotificationPreference preference,
        PurchasingEmailEventType eventType,
        CancellationToken cancellationToken
    )
    {
        // One event may send only one email to each person. The first check finds a request added in this
        // transaction, the second finds a saved one. A unique index in the database is the final protection.
        if (
            database
                .ChangeTracker.Entries<EmailOutboxMessage>()
                .Any(entry =>
                    entry.Entity.SupplierEventId == supplierEvent.Id && entry.Entity.RecipientUserId == recipientUserId
                )
            || await database
                .EmailOutboxMessages.AsNoTracking()
                .AnyAsync(
                    item => item.SupplierEventId == supplierEvent.Id && item.RecipientUserId == recipientUserId,
                    cancellationToken
                )
        )
            return;

        database.EmailOutboxMessages.Add(
            new EmailOutboxMessage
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
                NextAttemptAtUtc = clock.GetUtcNow().ToUniversalTime(),
            }
        );
    }
}
