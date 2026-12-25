using Aurevix.Api.Data;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Auth;

/// <summary>
/// Serializes email claims across API instances before checking Identity's normalized email.
/// The transaction-scoped PostgreSQL advisory lock avoids races without imposing a unique
/// index on legacy data that may already contain duplicate addresses.
/// Call only while a database transaction is active.
/// </summary>
internal static class EmailAddressGuard
{
    public static async Task<bool> IsAvailableAsync(
        ApplicationDbContext database,
        UserManager<ApplicationUser> users,
        string normalizedEmail,
        string? exceptUserId,
        CancellationToken cancellationToken
    )
    {
        if (string.IsNullOrWhiteSpace(normalizedEmail))
            return false;

        if (database.Database.IsNpgsql())
        {
            await database.Database.ExecuteSqlInterpolatedAsync(
                $"SELECT pg_advisory_xact_lock(hashtextextended({normalizedEmail}, 0))",
                cancellationToken
            );
        }

        var matches = users.Users.Where(user => user.NormalizedEmail == normalizedEmail);
        if (exceptUserId is not null)
            matches = matches.Where(user => user.Id != exceptUserId);

        return !await matches.AnyAsync(cancellationToken);
    }
}
