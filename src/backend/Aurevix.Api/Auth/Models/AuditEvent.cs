namespace Aurevix.Api.Auth;

internal enum AuditCode
{
    LoginSucceeded,
    LoginRejected,
    AccountLocked,
    MfaRequired,
    LogoutSucceeded,
    PasswordChanged,
    ProfileUpdated,
    AdminAccountCreated,
    AdminAccountUpdated,
    AdminAccountStatusChanged,
    AdminAccountRoleChanged,
    AdminAccountLocationChanged,
    AdminRolePermissionsChanged,
    EmailVerified,
    PasswordRecoveryRequested,
    PasswordRecoveryVerified,
    PasswordRecovered,
    AdminAccessDenied,
    LocationCreated,
    LocationUpdated,
    ReferenceCreated,
    ReferenceUpdated,
    ReferenceStatusChanged,
    ProductCreated,
    ProductUpdated,
}

public sealed class AuditEvent
{
    public Guid Id { get; init; }
    public DateTime OccurredAtUtc { get; init; }
    public string Code { get; init; } = "";
    public string Category { get; init; } = "";
    public string Outcome { get; init; } = "";
    public string? ActorUserId { get; init; }
    public string ActorDisplay { get; init; } = "";
    public string ActorRoles { get; init; } = "";
    public string? TargetType { get; init; }
    public string? TargetId { get; init; }
    public string CorrelationId { get; init; } = "";
    public string? ChangedFields { get; init; }
}
