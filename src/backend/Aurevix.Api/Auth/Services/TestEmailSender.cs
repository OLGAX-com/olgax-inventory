namespace Aurevix.Api.Auth;

public sealed class TestEmailSender : IAurevixEmailSender
{
    public int SendCount { get; private set; }
    public string? LastRecipient { get; private set; }

    public Task SendAsync(
        string recipientEmail,
        string recipientName,
        string subject,
        string textBody,
        CancellationToken cancellationToken
    )
    {
        SendCount++;
        LastRecipient = recipientEmail;
        return Task.CompletedTask;
    }
}
