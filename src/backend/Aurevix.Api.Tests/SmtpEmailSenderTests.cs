using System.Net;
using System.Net.Sockets;
using System.Text;
using Aurevix.Api.Auth;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class SmtpEmailSenderTests
{
    private sealed class Log : ILogger<SmtpEmailSender>
    {
        public List<string> Lines { get; } = [];

        public IDisposable? BeginScope<TState>(TState state)
            where TState : notnull => null;

        public bool IsEnabled(LogLevel level) => true;

        void ILogger.Log<TState>(
            LogLevel level,
            EventId id,
            TState state,
            Exception? exception,
            Func<TState, Exception?, string> formatter
        ) => Lines.Add(formatter(state, exception) + exception);
    }

    [Fact]
    public async Task Mime_send_completes_after_local_SMTP_sink_accepts_message()
    {
        using var server = new TcpListener(IPAddress.Loopback, 0);
        server.Start();
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(10));
        var sender = new SmtpEmailSender(
            Options.Create(
                new EmailSettings
                {
                    Host = "127.0.0.1",
                    Port = ((IPEndPoint)server.LocalEndpoint).Port,
                    UseSsl = false,
                    FromAddress = "sender@example.test",
                }
            ),
            new Log()
        );
        var receiving = AcceptOneMessageAsync(server, timeout.Token);

        await sender.SendMimeAsync(
            "recipient@example.test",
            "Account",
            "Verification code",
            "<p>Your AUREVIX code is 123456.</p>",
            "Your AUREVIX code is 123456.",
            timeout.Token
        );

        var wireMessage = await receiving;
        Assert.Contains("Subject: Verification code", wireMessage);
        Assert.Contains("multipart/alternative", wireMessage, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("text/plain", wireMessage, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("text/html", wireMessage, StringComparison.OrdinalIgnoreCase);
    }

    [Theory]
    [InlineData(465, true, "STARTTLS")]
    [InlineData(587, false, "STARTTLS")]
    [InlineData(587, true, "app password")]
    public async Task Gmail_configuration_errors_are_actionable_before_connecting(int port, bool tls, string error)
    {
        var log = new Log();
        var sender = new SmtpEmailSender(
            Options.Create(
                new EmailSettings
                {
                    Host = " SMTP.GMAIL.COM ",
                    Port = port,
                    UseSsl = tls,
                    Username = "test@example.test",
                    Password = "",
                }
            ),
            log
        );
        var failure = await Assert.ThrowsAsync<EmailDeliveryException>(() =>
            sender.SendAsync("recipient@example.test", "Account", "Private", "Body", CancellationToken.None)
        );
        Assert.False(failure.IsTransient);
        Assert.Equal("configuration", failure.FailureCode);
        Assert.Contains(error, Assert.Single(log.Lines));
        Assert.DoesNotContain("@", log.Lines[0]);
    }

    [Fact]
    public async Task Provider_rejection_logs_only_status_and_safe_diagnostics()
    {
        using var server = new TcpListener(IPAddress.Loopback, 0);
        server.Start();
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(10));
        var log = new Log();
        var sender = new SmtpEmailSender(
            Options.Create(
                new EmailSettings
                {
                    Host = "127.0.0.1",
                    Port = ((IPEndPoint)server.LocalEndpoint).Port,
                    UseSsl = false,
                    FromAddress = "sender@example.test",
                }
            ),
            log
        );
        var sensitive = Guid.NewGuid().ToString("N");
        var sending = sender.SendAsync("recipient@example.test", "Account", "Subject", sensitive, timeout.Token);
        using var connection = await server.AcceptTcpClientAsync(timeout.Token);
        using var stream = connection.GetStream();
        using var reader = new StreamReader(stream);
        using var writer = new StreamWriter(stream) { NewLine = "\r\n", AutoFlush = true };
        await writer.WriteLineAsync("220 localhost ready");
        Assert.StartsWith("EHLO ", await reader.ReadLineAsync(timeout.Token));
        await writer.WriteLineAsync("250 localhost");
        Assert.StartsWith("MAIL FROM:", await reader.ReadLineAsync(timeout.Token));
        await writer.WriteLineAsync($"535 5.7.8 Authentication rejected for recipient@example.test {sensitive}");
        var failure = await Assert.ThrowsAsync<EmailDeliveryException>(() => sending);
        var logged = Assert.Single(log.Lines);
        Assert.False(failure.IsTransient);
        Assert.Equal("smtp-rejected", failure.FailureCode);
        Assert.Contains("535", logged);
        Assert.Contains("5.7.8", logged);
        Assert.Contains("Authentication rejected", logged);
        Assert.DoesNotContain(sensitive, logged + failure);
        Assert.DoesNotContain("@example.test", logged + failure);
    }

    [Fact]
    public async Task Temporary_provider_rejection_is_marked_retryable()
    {
        using var server = new TcpListener(IPAddress.Loopback, 0);
        server.Start();
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(10));
        var log = new Log();
        var sender = new SmtpEmailSender(
            Options.Create(
                new EmailSettings
                {
                    Host = "127.0.0.1",
                    Port = ((IPEndPoint)server.LocalEndpoint).Port,
                    UseSsl = false,
                    FromAddress = "sender@example.test",
                }
            ),
            log
        );
        var sending = sender.SendAsync("recipient@example.test", "Account", "Subject", "Body", timeout.Token);
        using var connection = await server.AcceptTcpClientAsync(timeout.Token);
        using var stream = connection.GetStream();
        using var reader = new StreamReader(stream);
        using var writer = new StreamWriter(stream) { NewLine = "\r\n", AutoFlush = true };
        await writer.WriteLineAsync("220 localhost ready");
        Assert.StartsWith("EHLO ", await reader.ReadLineAsync(timeout.Token));
        await writer.WriteLineAsync("250 localhost");
        Assert.StartsWith("MAIL FROM:", await reader.ReadLineAsync(timeout.Token));
        await writer.WriteLineAsync("451 4.3.0 temporary provider failure");

        var failure = await Assert.ThrowsAsync<EmailDeliveryException>(() => sending);
        Assert.True(failure.IsTransient);
        Assert.Equal("smtp-temporary", failure.FailureCode);
        Assert.DoesNotContain("@example.test", string.Join(Environment.NewLine, log.Lines));
    }

    private static async Task<string> AcceptOneMessageAsync(TcpListener server, CancellationToken cancellationToken)
    {
        using var connection = await server.AcceptTcpClientAsync(cancellationToken);
        using var stream = connection.GetStream();
        using var reader = new StreamReader(stream, Encoding.ASCII, false, 1024, true);
        using var writer = new StreamWriter(stream, Encoding.ASCII, 1024, true) { NewLine = "\r\n", AutoFlush = true };
        await writer.WriteLineAsync("220 local test sink ready");
        Assert.StartsWith("EHLO ", await reader.ReadLineAsync(cancellationToken));
        await writer.WriteLineAsync("250 local test sink");
        Assert.StartsWith("MAIL FROM:", await reader.ReadLineAsync(cancellationToken));
        await writer.WriteLineAsync("250 sender accepted");
        Assert.StartsWith("RCPT TO:", await reader.ReadLineAsync(cancellationToken));
        await writer.WriteLineAsync("250 recipient accepted");
        Assert.Equal("DATA", await reader.ReadLineAsync(cancellationToken));
        await writer.WriteLineAsync("354 end with <CRLF>.<CRLF>");
        var message = new StringBuilder();
        while (await reader.ReadLineAsync(cancellationToken) is { } line && line != ".")
            message.AppendLine(line);
        await writer.WriteLineAsync("250 message accepted");
        if (await reader.ReadLineAsync(cancellationToken) == "QUIT")
            await writer.WriteLineAsync("221 closing connection");
        return message.ToString();
    }
}
