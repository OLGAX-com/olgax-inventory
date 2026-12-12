using System.Net;
using System.Net.Mail;
using Microsoft.Extensions.Options;

namespace Aurevix.Api.Auth;

public sealed class SmtpEmailSender(IOptions<EmailSettings> settings, ILogger<SmtpEmailSender> logger) : IAurevixEmailSender
{
    private readonly EmailSettings settings = settings.Value;

    public async Task SendAsync(string recipientEmail, string recipientName, string subject, string textBody, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(settings.Host) || string.IsNullOrWhiteSpace(settings.FromAddress))
            throw new InvalidOperationException("Email delivery is not configured.");
        using var message = new MailMessage
        {
            From = new MailAddress(settings.FromAddress, settings.FromName),
            Subject = subject,
            Body = textBody,
            IsBodyHtml = false
        };
        message.To.Add(new MailAddress(recipientEmail, recipientName));
        using var smtp = new SmtpClient(settings.Host, settings.Port)
        {
            EnableSsl = settings.UseSsl,
            DeliveryMethod = SmtpDeliveryMethod.Network,
            UseDefaultCredentials = false,
            Credentials = string.IsNullOrWhiteSpace(settings.Username) ? null
                : new NetworkCredential(settings.Username, settings.Password)
        };
        try { await smtp.SendMailAsync(message, cancellationToken); }
        catch (Exception error)
        {
            logger.LogError(error, "AUREVIX email delivery failed for recipient {RecipientDomain}.",
                recipientEmail.Contains('@') ? recipientEmail[(recipientEmail.LastIndexOf('@') + 1)..] : "unknown");
            throw;
        }
    }
}
