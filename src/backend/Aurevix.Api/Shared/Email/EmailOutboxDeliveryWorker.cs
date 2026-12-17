using Aurevix.Api.Modules.Purchasing.Notifications;

namespace Aurevix.Api.Shared.Email;

public sealed class EmailOutboxDeliveryWorker(
    IServiceScopeFactory scopeFactory,
    ILogger<EmailOutboxDeliveryWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            await using (var scope = scopeFactory.CreateAsyncScope())
            {
                var delivery = scope.ServiceProvider.GetRequiredService<EmailOutboxDeliveryService>();
                var sent = await delivery.DispatchDueAsync(stoppingToken);
                if (sent > 0) logger.LogInformation("Purchasing email outbox delivered {Count} message(s).", sent);
            }

            await Task.Delay(TimeSpan.FromSeconds(15), stoppingToken);
        }
    }
}
