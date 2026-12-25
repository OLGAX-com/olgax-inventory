using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Purchasing.Notifications;
using Aurevix.Api.Modules.Purchasing.Preferences;
using Aurevix.Api.Modules.Supplier;
using Aurevix.Api.Shared.Email;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class PurchasingEmailNotificationTests
{
    private sealed class RecordingSender : IAurevixEmailSender
    {
        public List<(string Email, string Name, string Subject, string Html, string Text)> Messages { get; } = [];
        public Queue<EmailDeliveryException> Failures { get; } = [];

        public Task SendAsync(
            string recipientEmail,
            string recipientName,
            string subject,
            string textBody,
            CancellationToken cancellationToken
        ) => SendMimeAsync(recipientEmail, recipientName, subject, string.Empty, textBody, cancellationToken);

        public Task SendMimeAsync(
            string recipientEmail,
            string recipientName,
            string subject,
            string htmlBody,
            string textBody,
            CancellationToken cancellationToken
        )
        {
            if (Failures.TryDequeue(out var failure))
                throw failure;
            Messages.Add((recipientEmail, recipientName, subject, htmlBody, textBody));
            return Task.CompletedTask;
        }
    }

    [Fact]
    public void Event_template_contains_reference_status_time_and_escaped_values()
    {
        var content = PurchasingEmailTemplateBuilder.Build(
            new EmailOutboxMessage
            {
                EventType = PurchasingEmailEventType.SupplierResponseUpdated,
                Reference = "<PO&42>",
                Status = "Accepted <now>",
                OccurredAtUtc = new DateTimeOffset(2026, 12, 16, 10, 30, 0, TimeSpan.Zero),
            }
        );

        Assert.Contains("<PO&42>", content.Subject, StringComparison.Ordinal);
        Assert.Contains("&lt;PO&amp;42&gt;", content.HtmlBody, StringComparison.Ordinal);
        Assert.DoesNotContain("<PO&42>", content.HtmlBody, StringComparison.Ordinal);
        Assert.Contains("Accepted &lt;now&gt;", content.HtmlBody, StringComparison.Ordinal);
        Assert.Contains("2026-12-16 10:30 UTC", content.TextBody, StringComparison.Ordinal);
        Assert.Contains("Review the latest response", content.TextBody, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Verified_purchasing_recipient_receives_one_email_per_persisted_event()
    {
        using var factory = new AuthenticationFactory();
        var buyer = await factory.CreateUserAsync("PurchasingManager");
        var supplier = await factory.CreateUserAsync("Supplier");
        await PrepareRecipientsAsync(factory, buyer, supplier, notifyBuyer: true, notifySupplier: true);
        var clock = new FixedClock(new DateTimeOffset(2026, 12, 16, 10, 30, 0, TimeSpan.Zero));
        var supplierEvent = await EnqueueSupplierResponseAsync(factory, buyer, supplier, clock);

        using (var read = new ApplicationDbContext(factory.DatabaseOptions))
        {
            Assert.Equal(1, await read.EmailOutboxMessages.CountAsync());
            var message = await read.EmailOutboxMessages.SingleAsync();
            Assert.Equal(supplierEvent, message.SupplierEventId);
            Assert.Equal(buyer.Id, message.RecipientUserId);
        }

        var sender = new RecordingSender();
        await using var database = new ApplicationDbContext(factory.DatabaseOptions);
        var delivery = new EmailOutboxDeliveryService(
            database,
            sender,
            clock,
            NullLogger<EmailOutboxDeliveryService>.Instance
        );
        Assert.Equal(1, await delivery.DispatchDueAsync(CancellationToken.None));
        Assert.Equal(0, await delivery.DispatchDueAsync(CancellationToken.None));

        var sent = Assert.Single(sender.Messages);
        Assert.Equal($"{buyer.UserName}@example.test", sent.Email);
        Assert.Contains("PO-EMAIL-TEST", sent.Subject, StringComparison.Ordinal);
        Assert.Contains("Accepted", sent.Text, StringComparison.Ordinal);
        Assert.Contains("cid:aurevix-logo", sent.Html, StringComparison.Ordinal);
        Assert.Equal(
            EmailOutboxStatus.Sent,
            (await database.EmailOutboxMessages.AsNoTracking().SingleAsync()).DeliveryStatus
        );
    }

    [Fact]
    public async Task Issued_order_uses_verified_supplier_identity_and_supplier_preference()
    {
        using var factory = new AuthenticationFactory();
        var buyer = await factory.CreateUserAsync("PurchasingManager");
        var supplier = await factory.CreateUserAsync("Supplier");
        await PrepareRecipientsAsync(factory, buyer, supplier, notifyBuyer: false, notifySupplier: true);
        var clock = new FixedClock(new DateTimeOffset(2026, 12, 16, 10, 30, 0, TimeSpan.Zero));
        var supplierEvent = NewSupplierEvent(buyer, supplier);

        await factory.MutateAsync(
            async (database, _) =>
            {
                database.SupplierEvents.Add(supplierEvent);
                await database.SaveChangesAsync();
                var outbox = new PurchasingEmailOutboxService(database, clock);
                await outbox.EnqueueSupplierAsync(
                    supplierEvent,
                    PurchasingEmailEventType.PurchaseOrderIssued,
                    CancellationToken.None
                );
                await outbox.EnqueueSupplierAsync(
                    supplierEvent,
                    PurchasingEmailEventType.PurchaseOrderIssued,
                    CancellationToken.None
                );
                await database.SaveChangesAsync();
            }
        );

        var sender = new RecordingSender();
        await using var database = new ApplicationDbContext(factory.DatabaseOptions);
        var queued = await database.EmailOutboxMessages.AsNoTracking().SingleAsync();
        Assert.Equal(supplier.Id, queued.RecipientUserId);
        Assert.Equal(EmailRecipientRole.Supplier, queued.RecipientRole);
        var delivery = new EmailOutboxDeliveryService(
            database,
            sender,
            clock,
            NullLogger<EmailOutboxDeliveryService>.Instance
        );
        Assert.Equal(1, await delivery.DispatchDueAsync(CancellationToken.None));
        Assert.Equal($"{supplier.UserName}@example.test", Assert.Single(sender.Messages).Email);
    }

    [Fact]
    public async Task Disabled_preferences_and_unverified_accounts_do_not_get_queued()
    {
        using var factory = new AuthenticationFactory();
        var buyer = await factory.CreateUserAsync("PurchasingManager");
        var supplier = await factory.CreateUserAsync("Supplier");
        await PrepareRecipientsAsync(factory, buyer, supplier, notifyBuyer: false, notifySupplier: false);

        await factory.MutateAsync(
            async (database, _) =>
            {
                var supplierEvent = NewSupplierEvent(buyer, supplier);
                database.SupplierEvents.Add(supplierEvent);
                await database.SaveChangesAsync();
                var outbox = new PurchasingEmailOutboxService(database, TimeProvider.System);
                await outbox.EnqueuePurchasingManagerAsync(
                    supplierEvent,
                    EmailNotificationPreference.SupplierResponses,
                    PurchasingEmailEventType.SupplierResponseUpdated,
                    CancellationToken.None
                );
                await outbox.EnqueueSupplierAsync(
                    supplierEvent,
                    PurchasingEmailEventType.PurchaseOrderIssued,
                    CancellationToken.None
                );
                await database.SaveChangesAsync();

                var unverified = await database.Users.SingleAsync(user => user.Id == buyer.Id);
                unverified.EmailConfirmed = false;
                var preference = await database.PurchasingUserPreferences.SingleAsync(item => item.UserId == buyer.Id);
                preference.NotifyOnSupplierResponses = true;
                await database.SaveChangesAsync();

                var secondEvent = NewSupplierEvent(buyer, supplier);
                database.SupplierEvents.Add(secondEvent);
                await database.SaveChangesAsync();
                await outbox.EnqueuePurchasingManagerAsync(
                    secondEvent,
                    EmailNotificationPreference.SupplierResponses,
                    PurchasingEmailEventType.SupplierResponseUpdated,
                    CancellationToken.None
                );
                await database.SaveChangesAsync();
            }
        );

        await using var result = new ApplicationDbContext(factory.DatabaseOptions);
        Assert.Empty(await result.EmailOutboxMessages.ToListAsync());
    }

    [Fact]
    public async Task Supplier_notifications_use_only_the_linked_active_verified_supplier_account()
    {
        using var factory = new AuthenticationFactory();
        var buyer = await factory.CreateUserAsync("PurchasingManager");
        var supplier = await factory.CreateUserAsync("Supplier");
        await PrepareRecipientsAsync(factory, buyer, supplier, notifyBuyer: false, notifySupplier: true);
        var supplierEvent = NewSupplierEvent(buyer, supplier);

        await factory.MutateAsync(
            async (database, _) =>
            {
                database.SupplierEvents.Add(supplierEvent);
                await database.SaveChangesAsync();
                await new PurchasingEmailOutboxService(database, TimeProvider.System).EnqueueSupplierAsync(
                    supplierEvent,
                    PurchasingEmailEventType.PurchaseOrderIssued,
                    CancellationToken.None
                );
                await database.SaveChangesAsync();

                var profile = await database.SupplierProfiles.SingleAsync(item => item.UserId == supplier.Id);
                profile.Notifications = false;
                await database.SaveChangesAsync();

                var secondEvent = NewSupplierEvent(buyer, supplier);
                secondEvent.Reference = "PO-SUPPLIER-DISABLED";
                database.SupplierEvents.Add(secondEvent);
                await database.SaveChangesAsync();
                await new PurchasingEmailOutboxService(database, TimeProvider.System).EnqueueSupplierAsync(
                    secondEvent,
                    PurchasingEmailEventType.PurchaseOrderIssued,
                    CancellationToken.None
                );
                await database.SaveChangesAsync();
            }
        );

        await using var result = new ApplicationDbContext(factory.DatabaseOptions);
        var queued = await result.EmailOutboxMessages.AsNoTracking().ToListAsync();
        Assert.Single(queued);
        Assert.Equal(supplier.Id, queued[0].RecipientUserId);
        Assert.Equal(EmailRecipientRole.Supplier, queued[0].RecipientRole);
        var sender = new RecordingSender();
        await using var database = new ApplicationDbContext(factory.DatabaseOptions);
        var delivery = new EmailOutboxDeliveryService(
            database,
            sender,
            TimeProvider.System,
            NullLogger<EmailOutboxDeliveryService>.Instance
        );
        Assert.Equal(0, await delivery.DispatchDueAsync(CancellationToken.None));
        Assert.Empty(sender.Messages);
        Assert.Equal(
            EmailOutboxStatus.Suppressed,
            (await database.EmailOutboxMessages.AsNoTracking().SingleAsync()).DeliveryStatus
        );
    }

    [Fact]
    public async Task Transient_smtp_failure_is_retried_and_permanent_failure_is_not()
    {
        using var factory = new AuthenticationFactory();
        var buyer = await factory.CreateUserAsync("PurchasingManager");
        var supplier = await factory.CreateUserAsync("Supplier");
        await PrepareRecipientsAsync(factory, buyer, supplier, notifyBuyer: true, notifySupplier: false);
        var clock = new FixedClock(new DateTimeOffset(2026, 12, 16, 10, 30, 0, TimeSpan.Zero));
        var eventId = await EnqueueSupplierResponseAsync(factory, buyer, supplier, clock);
        var sender = new RecordingSender();
        sender.Failures.Enqueue(new EmailDeliveryException("smtp-temporary", true));

        await using var database = new ApplicationDbContext(factory.DatabaseOptions);
        var delivery = new EmailOutboxDeliveryService(
            database,
            sender,
            clock,
            NullLogger<EmailOutboxDeliveryService>.Instance
        );
        Assert.Equal(0, await delivery.DispatchDueAsync(CancellationToken.None));
        var pending = await database.EmailOutboxMessages.AsNoTracking().SingleAsync();
        Assert.Equal(EmailOutboxStatus.Pending, pending.DeliveryStatus);
        Assert.Equal("smtp-temporary", pending.LastFailureCode);
        Assert.Equal(1, pending.AttemptCount);
        Assert.Empty(sender.Messages);

        clock.Advance(TimeSpan.FromMinutes(1));
        Assert.Equal(1, await delivery.DispatchDueAsync(CancellationToken.None));
        Assert.Equal(
            EmailOutboxStatus.Sent,
            (await database.EmailOutboxMessages.AsNoTracking().SingleAsync()).DeliveryStatus
        );
        Assert.Single(sender.Messages);

        await factory.MutateAsync(
            async (db, _) =>
            {
                var supplierEvent = NewSupplierEvent(buyer, supplier);
                supplierEvent.Reference = "PO-PERMANENT";
                db.SupplierEvents.Add(supplierEvent);
                await db.SaveChangesAsync();
                await new PurchasingEmailOutboxService(db, clock).EnqueuePurchasingManagerAsync(
                    supplierEvent,
                    EmailNotificationPreference.SupplierResponses,
                    PurchasingEmailEventType.SupplierResponseUpdated,
                    CancellationToken.None
                );
                await db.SaveChangesAsync();
            }
        );
        sender.Failures.Enqueue(new EmailDeliveryException("smtp-rejected", false));
        Assert.Equal(0, await delivery.DispatchDueAsync(CancellationToken.None));
        var failed = await database
            .EmailOutboxMessages.AsNoTracking()
            .SingleAsync(message => message.SupplierEventId != eventId);
        Assert.Equal(EmailOutboxStatus.Failed, failed.DeliveryStatus);
        Assert.Equal(1, failed.AttemptCount);
        Assert.Single(sender.Messages);
    }

    [Fact]
    public async Task Failed_delivery_waits_longer_each_time_and_stops_after_five_attempts()
    {
        using var factory = new AuthenticationFactory();
        var buyer = await factory.CreateUserAsync("PurchasingManager");
        var supplier = await factory.CreateUserAsync("Supplier");
        await PrepareRecipientsAsync(factory, buyer, supplier, notifyBuyer: true, notifySupplier: false);
        var clock = new FixedClock(new DateTimeOffset(2026, 12, 16, 10, 30, 0, TimeSpan.Zero));
        await EnqueueSupplierResponseAsync(factory, buyer, supplier, clock);
        var sender = new RecordingSender();
        await using var database = new ApplicationDbContext(factory.DatabaseOptions);
        var delivery = new EmailOutboxDeliveryService(
            database,
            sender,
            clock,
            NullLogger<EmailOutboxDeliveryService>.Instance
        );
        int[] expectedWaitMinutes = [1, 5, 15, 60];

        for (var attempt = 1; attempt <= expectedWaitMinutes.Length; attempt++)
        {
            sender.Failures.Enqueue(new EmailDeliveryException("smtp-temporary", true));
            await delivery.DispatchDueAsync(CancellationToken.None);

            var waiting = await database.EmailOutboxMessages.AsNoTracking().SingleAsync();
            Assert.Equal(EmailOutboxStatus.Pending, waiting.DeliveryStatus);
            Assert.Equal(attempt, waiting.AttemptCount);
            var wait = TimeSpan.FromMinutes(expectedWaitMinutes[attempt - 1]);
            Assert.Equal(clock.GetUtcNow() + wait, waiting.NextAttemptAtUtc);
            clock.Advance(wait);
        }

        sender.Failures.Enqueue(new EmailDeliveryException("smtp-temporary", true));
        await delivery.DispatchDueAsync(CancellationToken.None);

        var stopped = await database.EmailOutboxMessages.AsNoTracking().SingleAsync();
        Assert.Equal(EmailOutboxStatus.Failed, stopped.DeliveryStatus);
        Assert.Equal(5, stopped.AttemptCount);
        Assert.Empty(sender.Messages);
    }

    [Fact]
    public async Task Message_claimed_by_a_stopped_worker_is_sent_only_after_its_lease_expires()
    {
        using var factory = new AuthenticationFactory();
        var buyer = await factory.CreateUserAsync("PurchasingManager");
        var supplier = await factory.CreateUserAsync("Supplier");
        await PrepareRecipientsAsync(factory, buyer, supplier, notifyBuyer: true, notifySupplier: false);
        var clock = new FixedClock(new DateTimeOffset(2026, 12, 16, 10, 30, 0, TimeSpan.Zero));
        await EnqueueSupplierResponseAsync(factory, buyer, supplier, clock);
        await factory.MutateAsync(
            async (db, _) =>
            {
                var claimed = await db.EmailOutboxMessages.SingleAsync();
                claimed.DeliveryStatus = EmailOutboxStatus.Processing;
                claimed.LeaseExpiresAtUtc = clock.GetUtcNow().AddMinutes(2);
                await db.SaveChangesAsync();
            }
        );
        var sender = new RecordingSender();
        await using var database = new ApplicationDbContext(factory.DatabaseOptions);
        var delivery = new EmailOutboxDeliveryService(
            database,
            sender,
            clock,
            NullLogger<EmailOutboxDeliveryService>.Instance
        );

        Assert.Equal(0, await delivery.DispatchDueAsync(CancellationToken.None));
        clock.Advance(TimeSpan.FromMinutes(2));
        Assert.Equal(1, await delivery.DispatchDueAsync(CancellationToken.None));

        Assert.Single(sender.Messages);
    }

    private static async Task PrepareRecipientsAsync(
        AuthenticationFactory factory,
        ApplicationUser buyer,
        ApplicationUser supplier,
        bool notifyBuyer,
        bool notifySupplier
    )
    {
        await factory.MutateAsync(
            async (database, _) =>
            {
                var purchasingUser = await database.Users.SingleAsync(user => user.Id == buyer.Id);
                purchasingUser.Email = $"{buyer.UserName}@example.test";
                purchasingUser.NormalizedEmail = purchasingUser.Email.ToUpperInvariant();
                purchasingUser.EmailConfirmed = true;
                var supplierUser = await database.Users.SingleAsync(user => user.Id == supplier.Id);
                supplierUser.Email = $"{supplier.UserName}@example.test";
                supplierUser.NormalizedEmail = supplierUser.Email.ToUpperInvariant();
                supplierUser.EmailConfirmed = true;
                database.PurchasingUserPreferences.Add(
                    new PurchasingUserPreference
                    {
                        Id = Guid.NewGuid(),
                        UserId = buyer.Id,
                        NotifyOnSupplierResponses = notifyBuyer,
                        NotifyOnDeliveryUpdates = notifyBuyer,
                        NotifyOnInvoiceUpdates = notifyBuyer,
                        Revision = 1,
                    }
                );
                database.SupplierProfiles.Add(
                    new SupplierProfile { UserId = supplier.Id, Notifications = notifySupplier }
                );
                await database.SaveChangesAsync();
            }
        );
    }

    private static async Task<Guid> EnqueueSupplierResponseAsync(
        AuthenticationFactory factory,
        ApplicationUser buyer,
        ApplicationUser supplier,
        TimeProvider clock
    )
    {
        var supplierEvent = NewSupplierEvent(buyer, supplier);
        await factory.MutateAsync(
            async (database, _) =>
            {
                database.SupplierEvents.Add(supplierEvent);
                await database.SaveChangesAsync();
                var outbox = new PurchasingEmailOutboxService(database, clock);
                await outbox.EnqueuePurchasingManagerAsync(
                    supplierEvent,
                    EmailNotificationPreference.SupplierResponses,
                    PurchasingEmailEventType.SupplierResponseUpdated,
                    CancellationToken.None
                );
                await outbox.EnqueuePurchasingManagerAsync(
                    supplierEvent,
                    EmailNotificationPreference.SupplierResponses,
                    PurchasingEmailEventType.SupplierResponseUpdated,
                    CancellationToken.None
                );
                await database.SaveChangesAsync();
            }
        );
        return supplierEvent.Id;
    }

    private static SupplierEvent NewSupplierEvent(ApplicationUser buyer, ApplicationUser supplier) =>
        new()
        {
            Id = Guid.NewGuid(),
            SupplierId = supplier.Id,
            BuyerId = buyer.Id,
            Kind = "Purchase order",
            Reference = "PO-EMAIL-TEST",
            Status = "Accepted",
            At = new DateTimeOffset(2026, 12, 16, 10, 30, 0, TimeSpan.Zero),
        };
}
