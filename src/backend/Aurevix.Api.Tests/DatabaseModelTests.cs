using Aurevix.Api.Data;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class DatabaseModelTests
{
    /// <summary>
    /// Fails when a table or column mapping changes without a migration. It compares the code with
    /// the last migration and never opens a connection.
    /// </summary>
    [Fact]
    public void Mapped_model_matches_the_last_migration()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseNpgsql("Host=localhost;Database=not-used")
            .Options;
        using var database = new ApplicationDbContext(options);

        Assert.False(database.Database.HasPendingModelChanges());
    }
}
