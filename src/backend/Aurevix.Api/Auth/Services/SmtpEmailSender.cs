using System.Net;
using System.Net.Mail;
using System.Net.Sockets;
using System.Security.Authentication;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Options;

namespace Aurevix.Api.Auth;

public sealed class SmtpEmailSender(IOptions<EmailSettings> settings, ILogger<SmtpEmailSender> logger) : IAurevixEmailSender
{
    private readonly EmailSettings settings = settings.Value;

    public async Task SendAsync(string recipientEmail, string recipientName, string subject, string textBody, CancellationToken cancellationToken)
    {
        var host = settings.Host.Trim();
        var gmail = host.Equals("smtp.gmail.com", StringComparison.OrdinalIgnoreCase);
        var username = settings.Username.Trim();
        var password = settings.Password;
        var from = settings.FromAddress.Trim();

        if (host.Length == 0 || settings.Port is < 1 or > 65535)
            throw ConfigurationError("Check Email:Smtp:Host and Port.");
        if (gmail)
        {
            // System.Net.Mail uses STARTTLS, not implicit TLS on port 465.
            if (settings.Port != 587 || !settings.UseSsl)
                throw ConfigurationError("Gmail requires Port=587 and UseSsl=true (STARTTLS).");
            if (!MailAddress.TryCreate(username, out var account) || account.Address != username)
                throw ConfigurationError("Set Username to the full Gmail account address.");
            // A Google app password is often copied in four space-separated groups.
            password = password.Trim().Replace(" ", "");
            if (password.Length == 0)
                throw ConfigurationError("Set Password to the Gmail account's app password.");
            if (!from.Equals(username, StringComparison.OrdinalIgnoreCase))
                logger.LogWarning("Gmail SMTP uses the authenticated Username as FromAddress. Check Email:Smtp:FromAddress.");
            from = username;
        }
        else if (from.Length == 0)
        {
            from = username;
        }

        var stage = "sender address";
        try
        {
            using var message = new MailMessage
            {
                From = new MailAddress(from, settings.FromName),
                Subject = subject,
                Body = textBody,
                IsBodyHtml = false
            };
            stage = "recipient address";
            message.To.Add(new MailAddress(recipientEmail, recipientName));
            stage = "SMTP connection and delivery";
            using var smtp = new SmtpClient(host, settings.Port)
            {
                EnableSsl = settings.UseSsl,
                DeliveryMethod = SmtpDeliveryMethod.Network,
                UseDefaultCredentials = false,
                Credentials = username.Length == 0 ? null : new NetworkCredential(username, password)
            };
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            timeout.CancelAfter(TimeSpan.FromSeconds(30));
            await smtp.SendMailAsync(message, timeout.Token);
            logger.LogInformation("SMTP server accepted the message for delivery.");
        }
        catch (Exception error) when (!cancellationToken.IsCancellationRequested)
        {
            // Never log exception text, SMTP replies, addresses, credentials or message content.
            logger.LogError("SMTP failed during {Stage} (Gmail={Gmail}, port={Port}, STARTTLS={Tls}). {Reason}",
                stage, gmail, settings.Port, settings.UseSsl, DescribeFailure(error));
            throw new InvalidOperationException("Email delivery failed.");
        }
    }

    private InvalidOperationException ConfigurationError(string detail)
    {
        logger.LogError("SMTP configuration error. {Detail}", detail);
        return new InvalidOperationException("Email delivery is not configured.");
    }

    internal static string DescribeFailure(Exception error)
    {
        for (Exception? cause = error; cause is not null; cause = cause.InnerException)
        {
            if (cause is SocketException socket) return $"Network error {socket.SocketErrorCode}.";
            if (cause is AuthenticationException) return "TLS handshake or certificate validation failed.";
            if (cause is OperationCanceledException or TimeoutException) return "SMTP operation timed out.";
        }
        if (error is not SmtpException smtp) return error.GetType().Name;
        // Extract only an enhanced SMTP status code, even if a reply contains private data.
        var code = Regex.Match(smtp.Message, @"(?<![\d.])[245]\.[0-7]\.[0-9]{1,3}(?!\d)").Value;
        var hint = (int)smtp.StatusCode switch
        {
            534 or 535 => "Authentication rejected. Check the Gmail account and app password.",
            530 when code == "5.7.0" => "Authentication required. Check STARTTLS, account and app password.",
            530 or 538 => "Check STARTTLS and SMTP authentication.",
            421 or 450 or 451 or 452 or 454 => "Temporary SMTP refusal. Check provider availability and quotas.",
            550 or 551 or 553 => "Address or sender policy rejected.",
            552 => "Message size or mailbox quota exceeded.",
            _ when smtp is SmtpFailedRecipientException => "Recipient rejected.",
            _ => "Check SMTP policy and transport settings."
        };
        return $"SMTP {(int)smtp.StatusCode} {code} ({smtp.StatusCode}). {hint}";
    }
}
