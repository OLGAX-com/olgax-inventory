using System.Threading.Channels;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Purchasing.Notifications;
using Aurevix.Api.Modules.Supplier;
using Aurevix.Api.Shared.Email;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Xunit;

namespace Aurevix.Api.Tests;

// The worker runs against the isolated test database. ManualClock replaces the real
// waiting time, so each test decides exactly when the next cycle starts.
public sealed class EmailOutboxDeliveryWorkerTests
{
    [Fact]
    public async Task Worker_delivers_a_due_message_and_then_waits()
    {
        var mailbox = new RecordingMailbox();
        using var factory = new AuthenticationFactory { Mailbox = mailbox };
        await QueueEmailAsync(factory);
        var clock = new ManualClock();
        using var worker = NewWorker(factory, clock, new RecordingLogger());

        await worker.StartAsync(CancellationToken.None);
        var wait = await clock.NextWaitAsync();
        await worker.StopAsync(CancellationToken.None);

        Assert.Equal(1, mailbox.SentCount);
        Assert.Equal(EmailOutboxStatus.Sent, await DeliveryStatusAsync(factory));
        Assert.Equal(EmailOutboxDeliveryWorker.PollingInterval, wait.Duration);
    }

    [Fact]
    public async Task Worker_delivers_the_message_after_a_temporary_database_failure()
    {
        var mailbox = new RecordingMailbox();
        using var factory = new AuthenticationFactory { Mailbox = mailbox };
        await QueueEmailAsync(factory);
        var clock = new ManualClock();
        var logger = new RecordingLogger();
        using var worker = NewWorker(factory, clock, logger);

        factory.FailDatabaseReads = true;
        await worker.StartAsync(CancellationToken.None);
        var waitAfterFailure = await clock.NextWaitAsync();
        factory.FailDatabaseReads = false;

        Assert.Equal(0, mailbox.SentCount);
        Assert.Equal(EmailOutboxStatus.Pending, await DeliveryStatusAsync(factory));
        Assert.Equal(EmailOutboxDeliveryWorker.PollingInterval, waitAfterFailure.Duration);
        var error = Assert.Single(logger.Errors);
        Assert.Contains(nameof(TimeoutException), error, StringComparison.Ordinal);
        Assert.DoesNotContain("Simulated test database outage", error, StringComparison.Ordinal);

        waitAfterFailure.Complete();
        await clock.NextWaitAsync();
        await worker.StopAsync(CancellationToken.None);

        Assert.Equal(1, mailbox.SentCount);
        Assert.Equal(EmailOutboxStatus.Sent, await DeliveryStatusAsync(factory));
    }

    [Fact]
    public async Task Cancellation_during_the_wait_stops_the_worker_without_another_cycle()
    {
        var mailbox = new RecordingMailbox();
        using var factory = new AuthenticationFactory { Mailbox = mailbox };
        var clock = new ManualClock();
        var logger = new RecordingLogger();
        using var worker = NewWorker(factory, clock, logger);

        await worker.StartAsync(CancellationToken.None);
        await clock.NextWaitAsync();
        await QueueEmailAsync(factory);
        await worker.StopAsync(CancellationToken.None);

        Assert.True(worker.ExecuteTask!.IsCompleted);
        Assert.False(worker.ExecuteTask.IsFaulted);
        Assert.Equal(0, mailbox.SentCount);
        Assert.Empty(logger.Errors);
    }

    [Fact]
    public async Task Shutdown_during_delivery_is_not_an_error_and_never_marks_the_message_sent()
    {
        var mailbox = new RecordingMailbox { WaitUntilCancelled = true };
        using var factory = new AuthenticationFactory { Mailbox = mailbox };
        await QueueEmailAsync(factory);
        var logger = new RecordingLogger();
        using var worker = NewWorker(factory, new ManualClock(), logger);

        await worker.StartAsync(CancellationToken.None);
        await mailbox.SendStarted.WaitAsync(TestTimeout);
        await worker.StopAsync(CancellationToken.None);

        Assert.True(worker.ExecuteTask!.IsCompleted);
        Assert.False(worker.ExecuteTask.IsFaulted);
        Assert.Empty(logger.Errors);
        // The lease stays in place, so another cycle can pick the message up when it expires.
        Assert.Equal(EmailOutboxStatus.Processing, await DeliveryStatusAsync(factory));
    }

    [Fact]
    public async Task Host_keeps_running_when_a_delivery_cycle_fails()
    {
        using var factory = new AuthenticationFactory { Mailbox = new RecordingMailbox() };
        var clock = new ManualClock();
        var worker = NewWorker(factory, clock, new RecordingLogger());
        var builder = Host.CreateEmptyApplicationBuilder(new HostApplicationBuilderSettings());
        builder.Services.AddHostedService(_ => worker);
        using var host = builder.Build();
        var stopping = host.Services.GetRequiredService<IHostApplicationLifetime>().ApplicationStopping;

        factory.FailDatabaseReads = true;
        await host.StartAsync();
        var firstWait = await clock.NextWaitAsync();
        firstWait.Complete();
        await clock.NextWaitAsync();

        Assert.False(stopping.IsCancellationRequested);
        await host.StopAsync();
        Assert.False(worker.ExecuteTask!.IsFaulted);
    }

    // Only a safety net: a broken worker fails the test instead of blocking the test run.
    private static readonly TimeSpan TestTimeout = TimeSpan.FromSeconds(10);

    private static EmailOutboxDeliveryWorker NewWorker(
        AuthenticationFactory factory,
        TimeProvider clock,
        ILogger<EmailOutboxDeliveryWorker> logger
    ) => new(factory.Services.GetRequiredService<IServiceScopeFactory>(), logger, clock);

    private static async Task QueueEmailAsync(AuthenticationFactory factory)
    {
        var supplier = await factory.CreateUserAsync("Supplier");
        await factory.MutateAsync(
            async (database, _) =>
            {
                var account = await database.Users.SingleAsync(user => user.Id == supplier.Id);
                account.Email = $"{supplier.UserName}@example.test";
                account.NormalizedEmail = account.Email.ToUpperInvariant();
                account.EmailConfirmed = true;
                database.SupplierProfiles.Add(new SupplierProfile { UserId = supplier.Id, Notifications = true });
                var supplierEvent = new SupplierEvent
                {
                    Id = Guid.NewGuid(),
                    SupplierId = supplier.Id,
                    Kind = "Purchase order",
                    Reference = "PO-WORKER-TEST",
                    Status = "Issued",
                    At = DateTimeOffset.UtcNow,
                };
                database.SupplierEvents.Add(supplierEvent);
                await database.SaveChangesAsync();
                await new PurchasingEmailOutboxService(database, TimeProvider.System).EnqueueSupplierAsync(
                    supplierEvent,
                    PurchasingEmailEventType.PurchaseOrderIssued,
                    CancellationToken.None
                );
                await database.SaveChangesAsync();
            }
        );
    }

    private static async Task<EmailOutboxStatus> DeliveryStatusAsync(AuthenticationFactory factory)
    {
        await using var database = new ApplicationDbContext(factory.DatabaseOptions);
        return (await database.EmailOutboxMessages.AsNoTracking().SingleAsync()).DeliveryStatus;
    }

    private sealed class RecordingMailbox : IAurevixEmailSender
    {
        private readonly TaskCompletionSource sendStarted = new(TaskCreationOptions.RunContinuationsAsynchronously);
        public bool WaitUntilCancelled { get; init; }
        public Task SendStarted => sendStarted.Task;
        public int SentCount { get; private set; }

        public async Task SendAsync(
            string recipientEmail,
            string recipientName,
            string subject,
            string textBody,
            CancellationToken cancellationToken
        )
        {
            sendStarted.TrySetResult();
            if (WaitUntilCancelled)
                await Task.Delay(Timeout.Infinite, cancellationToken);
            SentCount++;
        }
    }

    private sealed class RecordingLogger : ILogger<EmailOutboxDeliveryWorker>
    {
        public List<string> Errors { get; } = [];

        public IDisposable? BeginScope<TState>(TState state)
            where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(
            LogLevel logLevel,
            EventId eventId,
            TState state,
            Exception? exception,
            Func<TState, Exception?, string> formatter
        )
        {
            if (logLevel >= LogLevel.Error)
                Errors.Add(formatter(state, exception) + exception);
        }
    }

    private sealed class ManualClock : TimeProvider
    {
        private readonly Channel<ManualWait> waits = Channel.CreateUnbounded<ManualWait>();

        public override ITimer CreateTimer(TimerCallback callback, object? state, TimeSpan dueTime, TimeSpan period)
        {
            var wait = new ManualWait(dueTime, () => callback(state));
            waits.Writer.TryWrite(wait);
            return wait;
        }

        public async Task<ManualWait> NextWaitAsync() => await waits.Reader.ReadAsync().AsTask().WaitAsync(TestTimeout);
    }

    private sealed class ManualWait(TimeSpan duration, Action complete) : ITimer
    {
        public TimeSpan Duration { get; } = duration;

        public void Complete() => complete();

        public bool Change(TimeSpan dueTime, TimeSpan period) => true;

        public void Dispose() { }

        public ValueTask DisposeAsync() => ValueTask.CompletedTask;
    }
}
