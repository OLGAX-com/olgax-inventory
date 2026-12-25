using Aurevix.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Auth;

public sealed record AuditListItem(
    Guid Id,
    DateTime OccurredAtUtc,
    string Code,
    string Title,
    string Category,
    string Outcome,
    string ActorDisplay,
    string ActorRoles,
    string? TargetType,
    string? TargetId
);

public sealed record AuditEventDetails(AuditListItem Event, string[] ChangedFields);

public sealed record AuditPage(IReadOnlyList<AuditListItem> Items, int Total, int Page, int PageSize, DateTime AsOfUtc);

public sealed class AuditEventQuery(ApplicationDbContext database, TimeProvider clock)
{
    private static readonly Dictionary<string, string> Titles = new()
    {
        [nameof(AuditCode.LoginSucceeded)] = "Signed in",
        [nameof(AuditCode.LoginRejected)] = "Sign-in rejected",
        [nameof(AuditCode.AccountLocked)] = "Account locked",
        [nameof(AuditCode.MfaRequired)] = "Sign-in requires MFA",
        [nameof(AuditCode.LogoutSucceeded)] = "Signed out",
        [nameof(AuditCode.PasswordChanged)] = "Password changed",
        [nameof(AuditCode.ProfileUpdated)] = "Profile updated",
        [nameof(AuditCode.AdminAccountCreated)] = "Admin account created",
        [nameof(AuditCode.AdminAccountUpdated)] = "Admin account updated",
        [nameof(AuditCode.AdminAccountStatusChanged)] = "Admin account status changed",
        [nameof(AuditCode.AdminAccountRoleChanged)] = "Admin account role changed",
        [nameof(AuditCode.AdminAccountLocationChanged)] = "Admin account location changed",
        [nameof(AuditCode.AdminRolePermissionsChanged)] = "Role permission settings changed",
        [nameof(AuditCode.EmailVerified)] = "Email verified",
        [nameof(AuditCode.PasswordRecoveryRequested)] = "Password recovery requested",
        [nameof(AuditCode.PasswordRecoveryVerified)] = "Password recovery verified",
        [nameof(AuditCode.PasswordRecovered)] = "Password recovered",
        [nameof(AuditCode.AdminAccessDenied)] = "Admin access denied",
        [nameof(AuditCode.LocationCreated)] = "Location created",
        [nameof(AuditCode.LocationUpdated)] = "Location updated",
        [nameof(AuditCode.ReferenceCreated)] = "Catalog reference created",
        [nameof(AuditCode.ReferenceUpdated)] = "Catalog reference updated",
        [nameof(AuditCode.ReferenceStatusChanged)] = "Catalog reference status changed",
        [nameof(AuditCode.ProductCreated)] = "Product created",
        [nameof(AuditCode.ProductUpdated)] = "Product updated",
    };

    internal static bool SupportedCategory(string? category) =>
        category is null or "" or "accounts" or "access" or "catalog" or "inventory" or "purchasing" or "locations";

    internal static bool SupportedPeriod(string period) => period is "24h" or "7" or "30" or "90" or "all";

    public async Task<AuditPage> ListAsync(
        string period,
        string? category,
        string? search,
        int page,
        int pageSize,
        DateTimeOffset? asOf,
        CancellationToken cancellationToken
    )
    {
        var now = clock.GetUtcNow().UtcDateTime;
        var end = asOf?.UtcDateTime is { } requested && requested < now ? requested : now;
        var days = period switch
        {
            "24h" => 1,
            "7" => 7,
            "30" => 30,
            "90" => 90,
            _ => 0,
        };
        var events = database.AuditEvents.AsNoTracking().Where(item => item.OccurredAtUtc <= end);
        if (days > 0 && end > DateTime.MinValue.AddDays(days))
        {
            var start = end.AddDays(-days);
            events = events.Where(item => item.OccurredAtUtc > start);
        }
        if (!string.IsNullOrEmpty(category))
            events = events.Where(item => item.Category == category);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = string.Join(" ", search.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries))
                .ToLowerInvariant();
            var matches = Titles
                .Where(pair => pair.Value.Contains(term, StringComparison.OrdinalIgnoreCase))
                .Select(pair => pair.Key)
                .ToArray();
            var eventId = Guid.TryParse(term, out var id) ? id : (Guid?)null;
            events = events.Where(item =>
                item.Id == eventId
                || matches.Contains(item.Code)
                || item.Code.ToLower().Contains(term)
                || item.ActorDisplay.ToLower().Contains(term)
                || item.ActorRoles.ToLower().Contains(term)
                || (item.TargetId ?? "").ToLower().Contains(term)
                || (item.TargetType ?? "").ToLower().Contains(term)
            );
        }

        var total = await events.CountAsync(cancellationToken);
        var lastPage = total == 0 ? 1 : (total - 1) / pageSize + 1;
        page = Math.Min(page, lastPage);
        var rows = await events
            .OrderByDescending(item => item.OccurredAtUtc)
            .ThenByDescending(item => item.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);
        return new AuditPage(rows.Select(ToItem).ToArray(), total, page, pageSize, end);
    }

    public async Task<AuditEventDetails?> FindAsync(Guid id, CancellationToken cancellationToken)
    {
        var item = await database
            .AuditEvents.AsNoTracking()
            .SingleOrDefaultAsync(row => row.Id == id, cancellationToken);
        return item is null ? null : new AuditEventDetails(ToItem(item), item.ChangedFields?.Split(',') ?? []);
    }

    private static AuditListItem ToItem(AuditEvent item) =>
        new(
            item.Id,
            DateTime.SpecifyKind(item.OccurredAtUtc, DateTimeKind.Utc),
            item.Code,
            Titles.GetValueOrDefault(item.Code, "Account security event"),
            item.Category,
            item.Outcome,
            item.ActorDisplay,
            item.ActorRoles,
            item.TargetType,
            item.TargetId
        );
}
