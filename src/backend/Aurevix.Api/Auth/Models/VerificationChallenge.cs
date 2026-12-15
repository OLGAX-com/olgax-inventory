using Aurevix.Api.Data;

namespace Aurevix.Api.Auth;

public enum VerificationPurpose
{
    EmailVerification = 1,
    PasswordRecovery = 2
}

public sealed class VerificationChallenge
{
    public Guid Id { get; set; }
    public string UserId { get; set; } = string.Empty;
    public ApplicationUser User { get; set; } = null!;
    public VerificationPurpose Purpose { get; set; }
    public string NormalizedEmail { get; set; } = string.Empty;
    public string CodeDigest { get; set; } = string.Empty;
    public DateTimeOffset CreatedAtUtc { get; set; }
    public DateTimeOffset ExpiresAtUtc { get; set; }
    public int AttemptCount { get; set; }
    public DateTimeOffset? ConsumedAtUtc { get; set; }
    public DateTimeOffset? InvalidatedAtUtc { get; set; }
    public string DeliveryStatus { get; set; } = "Pending";
}

public sealed class PasswordResetTicket
{
    public Guid Id { get; set; }
    public string UserId { get; set; } = string.Empty;
    public ApplicationUser User { get; set; } = null!;
    public string TicketDigest { get; set; } = string.Empty;
    public string NormalizedEmail { get; set; } = string.Empty;
    public DateTimeOffset CreatedAtUtc { get; set; }
    public DateTimeOffset ExpiresAtUtc { get; set; }
    public DateTimeOffset? ConsumedAtUtc { get; set; }
}
