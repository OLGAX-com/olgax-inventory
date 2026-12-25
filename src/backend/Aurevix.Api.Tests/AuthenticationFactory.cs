using System.Net.Http.Json;
using System.Security.Cryptography;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Supplier;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Npgsql;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class AuthenticationFactory : WebApplicationFactory<Program>
{
    private readonly SqliteConnection? sqlite;
    private readonly bool concurrentBrowserRequests;
    private readonly string? postgresAdmin;
    private readonly string? databaseName;
    private readonly string? postgresConnection;
    private readonly string dataProtectionPath = Path.Combine(
        AppContext.BaseDirectory,
        "test-data-protection",
        Guid.NewGuid().ToString("N")
    );
    private int cleanupStarted;
    public string? CleanupFailure { get; private set; }

    public bool DisposableDatabaseExists()
    {
        if (databaseName is null || postgresAdmin is null)
            return false;
        using var admin = new NpgsqlConnection(postgresAdmin);
        admin.Open();
        using var command = new NpgsqlCommand(
            "SELECT EXISTS (SELECT 1 FROM pg_database WHERE datname = @databaseName)",
            admin
        );
        command.Parameters.AddWithValue("databaseName", databaseName);
        return (bool)command.ExecuteScalar()!;
    }

    public string SigningKey { get; } = Convert.ToBase64String(RandomNumberGenerator.GetBytes(64));
    public const string Issuer = "aurevix-isolated-tests";
    public const string Audience = "aurevix-test-client";
    public string Password { get; } = "Aa9!" + Convert.ToHexString(RandomNumberGenerator.GetBytes(24));
    public IAurevixEmailSender? Mailbox { get; init; }
    public bool OmitOtpHmacSecret { get; init; }
    public bool FailDatabaseReads { get; set; }
    public bool FailAuditWrites { get; set; }
    public DbContextOptions<ApplicationDbContext> DatabaseOptions { get; }

    public AuthenticationFactory(
        bool postgres = false,
        bool initialMigrationOnly = false,
        bool concurrentBrowserRequests = false
    )
    {
        this.concurrentBrowserRequests = concurrentBrowserRequests;
        var options = new DbContextOptionsBuilder<ApplicationDbContext>();
        if (postgres)
        {
            postgresAdmin = Environment.GetEnvironmentVariable("AUREVIX_TEST_POSTGRES_CONNECTION")
                ?? throw new InvalidOperationException("An explicit PostgreSQL test connection is required.");
            // Never migrate or delete the supplied database. Create a fresh disposable database.
            databaseName = "aurevix_auth_test_" + Guid.NewGuid().ToString("N");
            using var admin = new NpgsqlConnection(postgresAdmin);
            admin.Open();
            using var create = new NpgsqlCommand($"CREATE DATABASE \"{databaseName}\"", admin);
            create.ExecuteNonQuery();
            var connection = new NpgsqlConnectionStringBuilder(postgresAdmin) { Database = databaseName };
            postgresConnection = connection.ConnectionString;
            options.UseNpgsql(postgresConnection);
        }
        else
        {
            // Parallel browser requests need separate connections to the same isolated database.
            sqlite = new SqliteConnection(
                concurrentBrowserRequests
                    ? $"Data Source={Guid.NewGuid():N};Mode=Memory;Cache=Shared;Pooling=False"
                    : "Data Source=:memory:"
            );
            sqlite.Open();
            options.UseSqlite(sqlite);
            options.ReplaceService<IModelCustomizer, SqliteTestModelCustomizer>();
        }
        DatabaseOptions = options.Options;
        using var database = new ApplicationDbContext(DatabaseOptions);
        if (postgres)
            database.GetService<IMigrator>().Migrate(initialMigrationOnly ? "20261022070211_InitialIdentity" : null);
        else
            database.Database.EnsureCreated();
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.UseSetting("ConnectionStrings:DefaultConnection", "Host=localhost;Database=unused_test_placeholder");
        builder.UseSetting("Jwt:Key", SigningKey);
        if (!OmitOtpHmacSecret)
            builder.UseSetting("Security:OtpHmacSecret", Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)));
        builder.UseSetting("Jwt:Issuer", Issuer);
        builder.UseSetting("Jwt:Audience", Audience);
        builder.UseSetting("Logging:LogLevel:Default", "None");
        // Prevent Windows Event Log provider write-permission errors from masking
        // the exception responses exercised by the outage tests.
        builder.UseSetting("Logging:EventLog:LogLevel:Default", "None");
        builder.ConfigureServices(services =>
        {
            // Identity reset/recovery tokens require a Data Protection key ring.
            // Keep test keys isolated under the test output directory rather than
            // writing into the developer's persistent Windows profile.
            services.AddDataProtection().PersistKeysToFileSystem(new DirectoryInfo(dataProtectionPath));
            services.RemoveAll<DbContextOptions<ApplicationDbContext>>();
            // EF 9+ retains AddDbContext configuration separately from its options.
            // Remove the production provider callback before selecting the isolated test provider.
            services.RemoveAll<IDbContextOptionsConfiguration<ApplicationDbContext>>();
            services.RemoveAll<ApplicationDbContext>();
            services.AddDbContext<ApplicationDbContext>(options =>
            {
                if (sqlite is not null && concurrentBrowserRequests)
                    options.UseSqlite(sqlite.ConnectionString);
                else if (sqlite is not null)
                    options.UseSqlite(sqlite);
                else
                    options.UseNpgsql(postgresConnection);
                if (sqlite is not null)
                    options.ReplaceService<IModelCustomizer, SqliteTestModelCustomizer>();
                options.AddInterceptors(new FailingReadsInterceptor(this), new FailingAuditWritesInterceptor(this));
            });
            if (Mailbox != null)
                services.AddSingleton(Mailbox);
            services.AddControllers().AddApplicationPart(typeof(PurchasingProbeController).Assembly);
        });
    }

    public HttpClient NewClient() =>
        CreateClient(
            new WebApplicationFactoryClientOptions
            {
                BaseAddress = new Uri("https://localhost"),
                AllowAutoRedirect = false,
            }
        );

    public async Task<ApplicationUser> CreateUserAsync(string? role = "Admin")
    {
        using var scope = Services.CreateScope();
        var manager = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        var user = new ApplicationUser { UserName = "user-" + Guid.NewGuid().ToString("N"), LockoutEnabled = true };
        var created = await manager.CreateAsync(user, Password);
        Assert.True(
            created.Succeeded,
            string.Join(" | ", created.Errors.Select(error => $"{error.Code}: {error.Description}"))
        );
        if (role is not null)
            Assert.True((await manager.AddToRoleAsync(user, role)).Succeeded);
        return user;
    }

    public async Task MutateAsync(Func<ApplicationDbContext, UserManager<ApplicationUser>, Task> action)
    {
        using var scope = Services.CreateScope();
        await action(
            scope.ServiceProvider.GetRequiredService<ApplicationDbContext>(),
            scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>()
        );
    }

    public async Task<LoginResponse> LoginAsync(HttpClient client, ApplicationUser user)
    {
        using var reply = await client.PostAsJsonAsync(
            "/api/auth/login",
            new { username = user.UserName, password = Password }
        );
        reply.EnsureSuccessStatusCode();
        return (await reply.Content.ReadFromJsonAsync<LoginResponse>())!;
    }

    protected override void Dispose(bool disposing)
    {
        try
        {
            base.Dispose(disposing);
        }
        finally
        {
            if (disposing && Interlocked.Exchange(ref cleanupStarted, 1) == 0)
            {
                sqlite?.Dispose();
                if (databaseName is not null)
                {
                    try
                    {
                        using var admin = new NpgsqlConnection(postgresAdmin);
                        admin.Open();
                        using var drop = new NpgsqlCommand(
                            $"DROP DATABASE IF EXISTS \"{databaseName}\" WITH (FORCE)",
                            admin
                        );
                        drop.ExecuteNonQuery();
                    }
                    catch (Exception error)
                    {
                        // Keep an assertion or migration failure as the primary test failure.
                        CleanupFailure = error is PostgresException postgresError
                            ? $"PostgreSQL cleanup failed ({postgresError.SqlState})."
                            : $"PostgreSQL cleanup failed ({error.GetType().Name}).";
                    }
                }

                try
                {
                    if (Directory.Exists(dataProtectionPath))
                        Directory.Delete(dataProtectionPath, recursive: true);
                }
                catch (IOException)
                {
                    // Test key cleanup must not mask the test failure.
                }
                catch (UnauthorizedAccessException)
                {
                    // Test key cleanup must not mask the test failure.
                }
            }
        }
    }

    // SQLite cannot translate DateTimeOffset comparisons or decimal ordering.
    // Keep the production queries intact and store sortable UTC ticks and cents in test databases.
    private sealed class SqliteTestModelCustomizer(ModelCustomizerDependencies dependencies)
        : RelationalModelCustomizer(dependencies)
    {
        public override void Customize(ModelBuilder modelBuilder, DbContext context)
        {
            base.Customize(modelBuilder, context);
            modelBuilder
                .Entity<SupplierOffer>()
                .Property(x => x.ValidUntilUtc)
                .HasConversion(value => value!.Value.UtcTicks, ticks => new DateTimeOffset(ticks, TimeSpan.Zero));
            modelBuilder
                .Entity<SupplierOffer>()
                .Property(x => x.UnitPrice)
                .HasConversion(price => (long)(price * 100m), cents => cents / 100m);
            modelBuilder
                .Entity<WarehouseKpiRevisionRequest>()
                .Property(x => x.CreatedAtUtc)
                .HasConversion(value => value.UtcTicks, ticks => new DateTimeOffset(ticks, TimeSpan.Zero));
            AddTextLengthChecks(modelBuilder);
        }

        // PostgreSQL rejects text that is longer than its column, but SQLite saves it. These checks
        // make SQLite reject it too, so a missing length rule fails here and not in production.
        private static void AddTextLengthChecks(ModelBuilder modelBuilder)
        {
            foreach (var entity in modelBuilder.Model.GetEntityTypes().ToArray())
            {
                foreach (var property in entity.GetDeclaredProperties().ToArray())
                {
                    if (property.ClrType != typeof(string) || property.GetMaxLength() is not { } length)
                        continue;
                    var column = property.GetColumnName();
                    entity.AddCheckConstraint(
                        $"CK_Length_{entity.GetTableName()}_{column}",
                        $"length(\"{column}\") <= {length}"
                    );
                }
            }
        }
    }

    private sealed class FailingAuditWritesInterceptor(AuthenticationFactory factory) : SaveChangesInterceptor
    {
        public override ValueTask<InterceptionResult<int>> SavingChangesAsync(
            DbContextEventData eventData,
            InterceptionResult<int> result,
            CancellationToken cancellationToken = default
        )
        {
            if (
                factory.FailAuditWrites
                && eventData.Context!.ChangeTracker.Entries<AuditEvent>().Any(entry => entry.State == EntityState.Added)
            )
                throw new DbUpdateException("Simulated audit insert failure.");
            return base.SavingChangesAsync(eventData, result, cancellationToken);
        }
    }

    private sealed class FailingReadsInterceptor(AuthenticationFactory factory) : DbCommandInterceptor
    {
        public override ValueTask<System.Data.Common.DbDataReader> ReaderExecutedAsync(
            System.Data.Common.DbCommand command,
            CommandExecutedEventData eventData,
            System.Data.Common.DbDataReader result,
            CancellationToken cancellationToken = default
        )
        {
            if (factory.FailDatabaseReads)
                throw new TimeoutException("Simulated test database outage.");
            return base.ReaderExecutedAsync(command, eventData, result, cancellationToken);
        }
    }
}

// Registered only by the test factory, never by the production API.
[ApiController]
[Route("test/purchasing-access")]
[Authorize(Roles = "PurchasingManager")]
public sealed class PurchasingProbeController : ControllerBase
{
    [HttpGet]
    public IActionResult Get() => NoContent();
}

public sealed class PostgresFactAttribute : FactAttribute
{
    public PostgresFactAttribute()
    {
        if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("AUREVIX_TEST_POSTGRES_CONNECTION")))
            Skip = "Live PostgreSQL not configured. Isolated SQLite tests are separate.";
    }
}
