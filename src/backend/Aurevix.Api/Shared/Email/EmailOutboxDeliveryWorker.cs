using Aurevix.Api.Modules.Purchasing.Notifications;

namespace Aurevix.Api.Shared.Email;

/// <summary>Runs inside the API and checks the email outbox at a fixed interval.</summary>
public sealed class EmailOutboxDeliveryWorker(
    IServiceScopeFactory scopeFactory,
    ILogger<EmailOutboxDeliveryWorker> logger,
    TimeProvider clock
) : BackgroundService
{
    public static readonly TimeSpan PollingInterval = TimeSpan.FromSeconds(15);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            await RunDeliveryCycleAsync(stoppingToken);
            // The same wait applies after a failure, so a database outage cannot cause a tight retry loop.
            await Task.Delay(PollingInterval, clock, stoppingToken);
        }
    }

    private async Task RunDeliveryCycleAsync(CancellationToken stoppingToken)
    {
        try
        {
            await using var scope = scopeFactory.CreateAsyncScope();
            var delivery = scope.ServiceProvider.GetRequiredService<EmailOutboxDeliveryService>();
            var sent = await delivery.DispatchDueAsync(stoppingToken);
            if (sent > 0)
                logger.LogInformation("Purchasing email outbox delivered {Count} message(s).", sent);
        }
        // An unhandled exception in a background service stops the whole API, so a failed cycle is
        // logged and retried. Cancellation during shutdown is normal and must pass through.
        catch (Exception error) when (!stoppingToken.IsCancellationRequested)
        {
            // Log only the error types: exception text can contain addresses or connection details.
            logger.LogError(
                "Purchasing email outbox cycle failed ({ErrorType}, cause {CauseType}). Next attempt in {DelaySeconds} seconds.",
                error.GetType().Name,
                error.GetBaseException().GetType().Name,
                PollingInterval.TotalSeconds
            );
        }
    }
}
