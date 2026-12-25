using System.Data.Common;
using System.Threading.RateLimiting;
using Aurevix.Api.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;

namespace Aurevix.Api.Auth;

public sealed class AuditEventWriter(
    ApplicationDbContext database,
    IServiceScopeFactory scopes,
    AuditRejectionBudget budget,
    TimeProvider clock,
    ILogger<AuditEventWriter> logger
)
{
    private static readonly string[] KnownRoles =
    [
        "Admin",
        "BranchManager",
        "BranchStaff",
        "PurchasingManager",
        "WarehouseManager",
        "WarehouseStaff",
        "Supplier",
    ];

    internal AuditEvent Create(
        AuditCode code,
        AuthenticatedUser? actor = null,
        bool fullNameChanged = false,
        bool phoneChanged = false,
        string? affectedUserId = null,
        string? changedFields = null
    )
    {
        var actorId = SafeAccountId(actor?.Id);
        var display =
            actor?.Username is { Length: > 0 and <= 80 } name && name.All(SafeIdCharacter) ? name
            : actor is null ? "Unknown"
            : "Account";
        var accountTarget =
            code
            is AuditCode.AccountLocked
                or AuditCode.MfaRequired
                or AuditCode.PasswordChanged
                or AuditCode.ProfileUpdated
                or AuditCode.AdminAccountCreated
                or AuditCode.AdminAccountUpdated
                or AuditCode.AdminAccountStatusChanged
                or AuditCode.AdminAccountRoleChanged
                or AuditCode.AdminAccountLocationChanged
                or AuditCode.EmailVerified
                or AuditCode.PasswordRecoveryRequested
                or AuditCode.PasswordRecoveryVerified
                or AuditCode.PasswordRecovered;
        return new AuditEvent
        {
            Id = Guid.NewGuid(),
            OccurredAtUtc = clock.GetUtcNow().UtcDateTime,
            Code = code.ToString(),
            Category = code == AuditCode.AdminRolePermissionsChanged ? "access" : "accounts",
            Outcome = code switch
            {
                AuditCode.LoginRejected or AuditCode.MfaRequired => "rejected",
                AuditCode.AdminAccessDenied => "denied",
                _ => "succeeded",
            },
            ActorUserId = actorId,
            ActorDisplay = display,
            ActorRoles = actor is null ? "" : string.Join(", ", KnownRoles.Where(actor.Roles.Contains)),
            TargetType =
                code == AuditCode.AdminRolePermissionsChanged ? "IdentityRole"
                : accountTarget ? "UserAccount"
                : code is AuditCode.AdminAccessDenied ? "AdminResource"
                : null,
            TargetId =
                code == AuditCode.AdminRolePermissionsChanged ? SafeAccountId(affectedUserId)
                : accountTarget ? SafeAccountId(affectedUserId) ?? actorId
                : code is AuditCode.AdminAccessDenied ? "AdminAccess"
                : null,
            CorrelationId = Guid.NewGuid().ToString("N"),
            ChangedFields =
                code == AuditCode.ProfileUpdated
                    ? (fullNameChanged, phoneChanged) switch
                    {
                        (true, true) => "fullName,phoneNumber",
                        (true, false) => "fullName",
                        (false, true) => "phoneNumber",
                        _ => null,
                    }
                    : changedFields,
        };
    }

    internal AuditEvent CreateBusiness(
        AuditCode code,
        string category,
        AuthenticatedUser? actor,
        string targetType,
        string targetId,
        string changedFields
    )
    {
        var allowedCategories = new[] { "catalog", "locations" };
        var allowedFields = new[]
        {
            "name",
            "code",
            "type",
            "status",
            "parent",
            "address",
            "description",
            "category",
            "brand",
            "unit",
            "packaging",
            "variants",
            "sku",
            "measurementType",
        };
        var fields = string.Join(
            ",",
            changedFields.Split(',', StringSplitOptions.RemoveEmptyEntries).Where(allowedFields.Contains).Distinct()
        );
        var actorName =
            actor?.Username is { Length: > 0 and <= 80 } name && name.All(SafeIdCharacter) ? name : "Account";
        return new AuditEvent
        {
            Id = Guid.NewGuid(),
            OccurredAtUtc = clock.GetUtcNow().UtcDateTime,
            Code = code.ToString(),
            Category = allowedCategories.Contains(category) ? category : "catalog",
            Outcome = "succeeded",
            ActorUserId = SafeAccountId(actor?.Id),
            ActorDisplay = actorName,
            ActorRoles = actor is null ? "" : string.Join(", ", KnownRoles.Where(actor.Roles.Contains)),
            TargetType = targetType.Length <= 32 ? targetType : "MasterData",
            TargetId = targetId.Length <= 128 && targetId.All(SafeIdCharacter) ? targetId : null,
            CorrelationId = Guid.NewGuid().ToString("N"),
            ChangedFields = fields.Length <= 256 ? fields : null,
        };
    }

    internal async Task<bool> CommitAsync(
        IDbContextTransaction transaction,
        AuditEvent auditEvent,
        CancellationToken cancellationToken
    )
    {
        try
        {
            database.AuditEvents.Add(auditEvent);
            await database.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            return true;
        }
        catch (Exception error) when (IsStorageFailure(error))
        {
            database.Entry(auditEvent).State = EntityState.Detached;
            LogFailure(auditEvent);
            return false;
        }
    }

    internal async Task RecordAsync(AuditEvent auditEvent, CancellationToken cancellationToken)
    {
        if (auditEvent.Outcome is "rejected" or "denied")
        {
            using var lease = budget.Limiter.AttemptAcquire();
            if (!lease.IsAcquired)
                return;
        }

        // A failed optional insert must not affect Identity's context or tracked writes.
        await using var scope = scopes.CreateAsyncScope();
        var auditDatabase = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        try
        {
            auditDatabase.AuditEvents.Add(auditEvent);
            await auditDatabase.SaveChangesAsync(cancellationToken);
        }
        catch (Exception error) when (IsStorageFailure(error))
        {
            LogFailure(auditEvent);
        }
    }

    private static bool SafeIdCharacter(char value) => char.IsAsciiLetterOrDigit(value) || value is '_' or '-' or '.';

    private static string? SafeAccountId(string? id) =>
        id is { Length: > 0 and <= 128 } && id.All(SafeIdCharacter) ? id : null;

    private static bool IsStorageFailure(Exception error) =>
        error is DbUpdateException or DbException or TimeoutException;

    private void LogFailure(AuditEvent auditEvent) =>
        logger.LogError(
            "Authentication audit persistence failed for {EventCode}, event {EventId}.",
            auditEvent.Code,
            auditEvent.Id
        );
}

public sealed class AuditRejectionBudget : IDisposable
{
    internal FixedWindowRateLimiter Limiter { get; } =
        new(
            new FixedWindowRateLimiterOptions
            {
                PermitLimit = 120,
                Window = TimeSpan.FromMinutes(1),
                AutoReplenishment = true,
                QueueLimit = 0,
            }
        );

    public void Dispose() => Limiter.Dispose();
}
