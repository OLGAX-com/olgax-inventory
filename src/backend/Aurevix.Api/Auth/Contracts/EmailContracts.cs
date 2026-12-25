using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace Aurevix.Api.Auth;

public interface IAurevixEmailSender
{
    Task SendAsync(
        string recipientEmail,
        string recipientName,
        string subject,
        string textBody,
        CancellationToken cancellationToken
    );

    // Existing test and development senders remain compatible; production SMTP overrides this
    // to send a multipart/alternative message with the branded HTML view.
    Task SendMimeAsync(
        string recipientEmail,
        string recipientName,
        string subject,
        string htmlBody,
        string textBody,
        CancellationToken cancellationToken
    ) => SendAsync(recipientEmail, recipientName, subject, textBody, cancellationToken);
}

public sealed class EmailDeliveryException(string failureCode, bool isTransient)
    : InvalidOperationException("Email delivery failed.")
{
    public string FailureCode { get; } = failureCode;
    public bool IsTransient { get; } = isTransient;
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
    public int MaxEmailSendsPerHour { get; set; } = 5;
}

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed class SetupPasswordRequest
{
    [Required, StringLength(AccountLimits.MaximumPasswordLength)]
    public string CurrentPassword { get; set; } = "";

    [Required, StringLength(AccountLimits.MaximumPasswordLength)]
    public string NewPassword { get; set; } = "";

    [Required, StringLength(AccountLimits.MaximumPasswordLength), Compare(nameof(NewPassword))]
    public string ConfirmPassword { get; set; } = "";
}

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public class RegisteredEmailRequest
{
    [Required, EmailAddress, StringLength(254)]
    public string Email { get; set; } = "";
}

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public class VerifyCodeRequest : RegisteredEmailRequest
{
    [Required, RegularExpression("^[0-9]{6}$")]
    public string Code { get; set; } = "";
}

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed class ResetPasswordRequest : VerifyCodeRequest
{
    [Required, StringLength(AccountLimits.MaximumPasswordLength)]
    public string NewPassword { get; set; } = "";

    [Required, StringLength(AccountLimits.MaximumPasswordLength), Compare(nameof(NewPassword))]
    public string ConfirmPassword { get; set; } = "";
}

public sealed record CodeResponse(string Message, int ResendCooldownSeconds = 60);

public sealed record SetupResult(LoginResponse? Session = null, string? Error = null);

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed class SendMyEmailCodeRequest
{
    [EmailAddress, StringLength(254)]
    public string? Email { get; set; }
}

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed class VerifyMyEmailRequest
{
    [Required, StringLength(6, MinimumLength = 6), RegularExpression("^[0-9]{6}$")]
    public string Code { get; set; } = "";

    [EmailAddress, StringLength(254)]
    public string? Email { get; set; }
}

public sealed record EmailVerificationStatus(
    string? MaskedEmail,
    bool EmailConfirmed,
    bool CodePending = false,
    int ResendCooldownSeconds = 0,
    bool EmailRegistered = true,
    string? VerifiedEmail = null
);

public sealed record EmailVerificationCodeResponse(string Message, int ResendCooldownSeconds, string MaskedEmail);
