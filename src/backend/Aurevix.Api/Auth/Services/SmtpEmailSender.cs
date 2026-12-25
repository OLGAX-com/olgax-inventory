using System.Net;
using System.Net.Mail;
using System.Net.Mime;
using System.Net.Sockets;
using System.Security.Authentication;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Options;

namespace Aurevix.Api.Auth;

public sealed class SmtpEmailSender(IOptions<EmailSettings> settings, ILogger<SmtpEmailSender> logger)
    : IAurevixEmailSender
{
    private readonly EmailSettings settings = settings.Value;

    public Task SendAsync(
        string recipientEmail,
        string recipientName,
        string subject,
        string textBody,
        CancellationToken cancellationToken
    ) => SendCoreAsync(recipientEmail, recipientName, subject, null, textBody, cancellationToken);

    public Task SendMimeAsync(
        string recipientEmail,
        string recipientName,
        string subject,
        string htmlBody,
        string textBody,
        CancellationToken cancellationToken
    ) => SendCoreAsync(recipientEmail, recipientName, subject, htmlBody, textBody, cancellationToken);

    private async Task SendCoreAsync(
        string recipientEmail,
        string recipientName,
        string subject,
        string? htmlBody,
        string textBody,
        CancellationToken cancellationToken
    )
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
                logger.LogWarning(
                    "Gmail SMTP uses the authenticated Username as FromAddress. Check Email:Smtp:FromAddress."
                );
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
                SubjectEncoding = Encoding.UTF8,
                Body = textBody,
                BodyEncoding = Encoding.UTF8,
                IsBodyHtml = false,
            };

            if (!string.IsNullOrWhiteSpace(htmlBody))
            {
                var plainView = AlternateView.CreateAlternateViewFromString(
                    textBody,
                    Encoding.UTF8,
                    MediaTypeNames.Text.Plain
                );
                var htmlView = AlternateView.CreateAlternateViewFromString(
                    htmlBody,
                    Encoding.UTF8,
                    MediaTypeNames.Text.Html
                );
                var logoStream = typeof(SmtpEmailSender).Assembly.GetManifestResourceStream(
                    "Aurevix.Api.Resources.aurevix-logo.png"
                );

                if (logoStream is not null)
                {
                    var logo = new LinkedResource(logoStream, new ContentType("image/png"))
                    {
                        ContentId = "aurevix-logo",
                        TransferEncoding = TransferEncoding.Base64,
                    };
                    htmlView.LinkedResources.Add(logo);
                }
                else
                {
                    logger.LogWarning("AUREVIX email logo resource is missing; sending the email without the logo.");
                }

                message.AlternateViews.Add(plainView);
                message.AlternateViews.Add(htmlView);
            }

            stage = "recipient address";
            message.To.Add(new MailAddress(recipientEmail, recipientName));
            stage = "SMTP connection and delivery";
            using var smtp = new SmtpClient(host, settings.Port)
            {
                EnableSsl = settings.UseSsl,
                DeliveryMethod = SmtpDeliveryMethod.Network,
                UseDefaultCredentials = false,
                Credentials = username.Length == 0 ? null : new NetworkCredential(username, password),
            };
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            timeout.CancelAfter(TimeSpan.FromSeconds(30));
            await smtp.SendMailAsync(message, timeout.Token);
            logger.LogInformation("SMTP server accepted the message for delivery.");
        }
        catch (Exception error) when (!cancellationToken.IsCancellationRequested)
        {
            // Never log exception text, SMTP replies, addresses, credentials or message content.
            logger.LogError(
                "SMTP failed during {Stage} (Gmail={Gmail}, port={Port}, STARTTLS={Tls}). {Reason}",
                stage,
                gmail,
                settings.Port,
                settings.UseSsl,
                DescribeFailure(error)
            );
            throw new EmailDeliveryException(FailureCode(error), IsTransientFailure(error));
        }
    }

    private EmailDeliveryException ConfigurationError(string detail)
    {
        logger.LogError("SMTP configuration error. {Detail}", detail);
        return new EmailDeliveryException("configuration", false);
    }

    internal static bool IsTransientFailure(Exception error)
    {
        for (Exception? cause = error; cause is not null; cause = cause.InnerException)
        {
            if (cause is SocketException or OperationCanceledException or TimeoutException)
                return true;
            if (cause is SmtpException smtp && (int)smtp.StatusCode is >= 400 and < 500)
                return true;
        }
        return false;
    }

    private static string FailureCode(Exception error)
    {
        for (Exception? cause = error; cause is not null; cause = cause.InnerException)
        {
            if (cause is SocketException)
                return "network";
            if (cause is OperationCanceledException or TimeoutException)
                return "timeout";
            if (cause is AuthenticationException)
                return "tls";
            if (cause is SmtpException smtp)
                return (int)smtp.StatusCode is >= 400 and < 500 ? "smtp-temporary" : "smtp-rejected";
        }
        return "smtp-error";
    }

    internal static string DescribeFailure(Exception error)
    {
        for (Exception? cause = error; cause is not null; cause = cause.InnerException)
        {
            if (cause is SocketException socket)
                return $"Network error {socket.SocketErrorCode}.";
            if (cause is AuthenticationException)
                return "TLS handshake or certificate validation failed.";
            if (cause is OperationCanceledException or TimeoutException)
                return "SMTP operation timed out.";
        }
        if (error is not SmtpException smtp)
            return error.GetType().Name;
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
            _ => "Check SMTP policy and transport settings.",
        };
        return $"SMTP {(int)smtp.StatusCode} {code} ({smtp.StatusCode}). {hint}";
    }
}
