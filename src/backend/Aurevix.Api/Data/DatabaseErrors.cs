using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Aurevix.Api.Data;

/// <summary>
/// Recognizes the constraint that stopped a save, so an endpoint can answer with a clear message.
/// The automated tests use SQLite, which reports constraints only in its message text.
/// </summary>
public static class DatabaseErrors
{
    public static bool IsUniqueViolation(DbUpdateException error) =>
        Matches(error, PostgresErrorCodes.UniqueViolation, "UNIQUE constraint failed");

    public static bool IsForeignKeyViolation(DbUpdateException error) =>
        Matches(error, PostgresErrorCodes.ForeignKeyViolation, "FOREIGN KEY constraint failed");

    private static bool Matches(DbUpdateException error, string postgresCode, string sqliteText) =>
        error.InnerException is PostgresException postgres
            ? postgres.SqlState == postgresCode
            : error.InnerException?.Message.Contains(sqliteText, StringComparison.Ordinal) == true;
}
