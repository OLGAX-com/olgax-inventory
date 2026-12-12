namespace Aurevix.Api.Auth;

public interface IAurevixEmailSender
{
    Task SendAsync(string recipientEmail, string recipientName, string subject, string textBody, CancellationToken cancellationToken);
}

public sealed class EmailSettings
{
    public string Host { get; set; } = "";
    public int Port { get; set; } = 587;
    public bool UseSsl { get; set; } = true;
    public string Username { get; set; } = "";
    public string Password { get; set; } = "";
    public string FromAddress { get; set; } = "noreply@localhost";
    public string FromName { get; set; } = "AUREVIX IMS";
}

public sealed class RecoverySettings
{
    public int CodeLifetimeMinutes { get; set; } = 5;
    public int TicketLifetimeMinutes { get; set; } = 5;
    public int ResendCooldownSeconds { get; set; } = 60;
    public int MaxAttempts { get; set; } = 5;
    public int MaxEmailSendsPerHour { get; set; } = 5;
}
