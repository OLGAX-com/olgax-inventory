using System.Text.Json;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Admin.MasterData;
using Aurevix.Api.Modules.Supplier;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class SupplierProposalLinesMigrationCompatibilityTests
{
    private const string PreviousMigration = "20261220093824_SupplierDeliveryNotes";
    private const string ProposalLinesMigration = "20261220113207_SupplierProposalLines";
    private const string ExpectedDataDirectory = "aurevix-pg-utf8-4701b7ad3cc54829a9cda3c8167fc6a1";

    private sealed class MigrationVerificationFactAttribute : FactAttribute
    {
        public MigrationVerificationFactAttribute()
        {
            if (Environment.GetEnvironmentVariable("AUREVIX_SUPPLIER_MIGRATION_VERIFY") != "1")
                Skip =
                    "Set AUREVIX_SUPPLIER_MIGRATION_VERIFY=1 to run the guarded local PostgreSQL migration verification.";
            else if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("AUREVIX_TEST_POSTGRES_CONNECTION")))
                Skip = "AUREVIX_TEST_POSTGRES_CONNECTION is unavailable; no database was created.";
        }
    }

    [MigrationVerificationFact]
    public async Task ProposalLinesMigrationPreservesSupplierProposalOfferAndCatalogueData()
    {
        var rootConnectionString = Environment.GetEnvironmentVariable("AUREVIX_TEST_POSTGRES_CONNECTION")!;
        var root = new NpgsqlConnectionStringBuilder(rootConnectionString);
        Assert.Equal("127.0.0.1", root.Host);
        Assert.Equal(55432, root.Port);

        await using var admin = new NpgsqlConnection(rootConnectionString);
        await admin.OpenAsync();
        await VerifyExpectedDataDirectoryAsync(admin);

        var databaseName = "aurevix_supplier_proposal_migration_verify_" + Guid.NewGuid().ToString("N");
        Assert.Matches("^aurevix_supplier_proposal_migration_verify_[a-f0-9]{32}$", databaseName);
        await using (var create = new NpgsqlCommand($"CREATE DATABASE \"{databaseName}\"", admin))
            await create.ExecuteNonQueryAsync();

        try
        {
            var target = new NpgsqlConnectionStringBuilder(rootConnectionString) { Database = databaseName };
            var options = new DbContextOptionsBuilder<ApplicationDbContext>()
                .UseNpgsql(target.ConnectionString)
                .Options;
            await using (var historical = new ApplicationDbContext(options))
                await historical.Database.MigrateAsync(PreviousMigration);

            var seed = await SeedHistoricalSchemaAsync(options);
            var before = await CaptureExistingRowsAsync(options, seed);
            await using (var upgraded = new ApplicationDbContext(options))
                await upgraded.Database.MigrateAsync(ProposalLinesMigration);

            Assert.Equal(before, await CaptureExistingRowsAsync(options, seed));
            await VerifyMigrationHistoryAndSchemaAsync(options);
            await VerifyProposalLinePersistenceAsync(options, seed);
        }
        finally
        {
            Assert.Matches("^aurevix_supplier_proposal_migration_verify_[a-f0-9]{32}$", databaseName);
            await using var drop = new NpgsqlCommand($"DROP DATABASE IF EXISTS \"{databaseName}\" WITH (FORCE)", admin);
            await drop.ExecuteNonQueryAsync();
        }
    }

    private static async Task VerifyExpectedDataDirectoryAsync(NpgsqlConnection connection)
    {
        await using var command = new NpgsqlCommand("SELECT current_setting('data_directory')", connection);
        var actual = Path.GetFullPath((string)(await command.ExecuteScalarAsync())!);
        var expected = Path.GetFullPath(
            Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "Temp",
                ExpectedDataDirectory
            )
        );
        Assert.True(
            string.Equals(actual, expected, StringComparison.OrdinalIgnoreCase),
            "Refusing to create a verification database: PostgreSQL data_directory is not the expected isolated local directory."
        );
    }

    private static async Task<SeedIds> SeedHistoricalSchemaAsync(DbContextOptions<ApplicationDbContext> options)
    {
        var supplierId = "supplier-proposal-migration";
        var buyerId = "buyer-proposal-migration";
        var category = new Category
        {
            Id = Guid.NewGuid(),
            Name = "Migration Category",
            NormalizedName = "MIGRATION CATEGORY",
            Code = "MIGPROP",
            NormalizedCode = "MIGPROP",
        };
        var unit = new Unit
        {
            Id = Guid.NewGuid(),
            Name = "Each",
            NormalizedName = "EACH",
            Code = "EA",
            NormalizedCode = "EA",
        };
        var product = new Product
        {
            Id = Guid.NewGuid(),
            Name = "Migration Product",
            CategoryId = category.Id,
            Category = category,
            BaseUnitId = unit.Id,
            BaseUnit = unit,
        };
        var variant = new ProductVariant
        {
            Id = Guid.NewGuid(),
            ProductId = product.Id,
            Size = "250 g",
            NormalizedSize = "250 G",
            Barcode = "PROP-MIGRATION-BARCODE",
        };
        var sku = new ProductSku
        {
            Id = Guid.NewGuid(),
            ProductId = product.Id,
            VariantId = variant.Id,
            Sku = "PROP-MIGRATION-SKU",
            NormalizedSku = "PROP-MIGRATION-SKU",
        };
        var proposal = new SupplierProposal
        {
            Id = Guid.NewGuid(),
            SupplierId = supplierId,
            BuyerId = buyerId,
            Details = SupplierPortalService.Serialize(
                new Offer(
                    "Legacy Proposal Product",
                    "LEGACY-PROP",
                    "Food",
                    "Each",
                    "",
                    "",
                    "Legacy details",
                    "12.50",
                    "2",
                    "10",
                    "",
                    "",
                    "",
                    "Legacy proposal record"
                )
            ),
            Status = "Pending review",
            UpdatedAt = DateTimeOffset.UtcNow,
            Version = 3,
        };
        var now = DateTimeOffset.UtcNow;
        var offer = new SupplierOffer
        {
            SupplierId = supplierId,
            ProductSkuId = sku.Id,
            CurrencyCode = "LKR",
            UnitPrice = 12.50m,
            AvailableQuantity = 9.500m,
            Status = "Active",
            Version = 2,
            CreatedAtUtc = now.AddDays(-1),
            UpdatedAtUtc = now,
        };
        offer.Revisions.Add(
            new SupplierOfferRevision
            {
                SupplierOfferId = offer.Id,
                Revision = 2,
                ProductSkuId = sku.Id,
                SkuSnapshot = sku.Sku,
                ProductNameSnapshot = product.Name,
                UnitNameSnapshot = unit.Name,
                CurrencyCode = "LKR",
                UnitPrice = offer.UnitPrice,
                AvailableQuantity = offer.AvailableQuantity,
                Status = offer.Status,
                ActorId = supplierId,
                ChangedAtUtc = now,
            }
        );

        await using var db = new ApplicationDbContext(options);
        db.Users.AddRange(User(supplierId, "Migration Supplier"), User(buyerId, "Migration Buyer"));
        db.AddRange(category, unit, product, variant, sku, proposal, offer);
        await db.SaveChangesAsync();
        return new SeedIds(proposal.Id, supplierId, buyerId, product.Id, variant.Id, sku.Id, offer.Id);
    }

    private static ApplicationUser User(string id, string name) =>
        new()
        {
            Id = id,
            UserName = id,
            NormalizedUserName = id.ToUpperInvariant(),
            FullName = name,
            Email = id + "@example.test",
            NormalizedEmail = (id + "@example.test").ToUpperInvariant(),
            EmailConfirmed = true,
            SecurityStamp = Guid.NewGuid().ToString(),
            ConcurrencyStamp = Guid.NewGuid().ToString(),
        };

    private static async Task<string> CaptureExistingRowsAsync(
        DbContextOptions<ApplicationDbContext> options,
        SeedIds seed
    )
    {
        await using var db = new ApplicationDbContext(options);
        var proposals = await db
            .SupplierProposals.AsNoTracking()
            .Where(x => x.Id == seed.ProposalId)
            .Select(x => new
            {
                x.Id,
                x.SupplierId,
                x.BuyerId,
                x.Details,
                x.Status,
                x.UpdatedAt,
                x.Version,
            })
            .ToArrayAsync();
        var products = await db
            .Products.AsNoTracking()
            .Where(x => x.Id == seed.ProductId)
            .Select(x => new
            {
                x.Id,
                x.Name,
                x.CategoryId,
                x.BaseUnitId,
                x.Status,
                x.Version,
            })
            .ToArrayAsync();
        var variants = await db
            .ProductVariants.AsNoTracking()
            .Where(x => x.Id == seed.VariantId)
            .Select(x => new
            {
                x.Id,
                x.ProductId,
                x.Size,
                x.NormalizedSize,
                x.Barcode,
            })
            .ToArrayAsync();
        var skus = await db
            .ProductSkus.AsNoTracking()
            .Where(x => x.Id == seed.ProductSkuId)
            .Select(x => new
            {
                x.Id,
                x.ProductId,
                x.VariantId,
                x.Sku,
                x.NormalizedSku,
            })
            .ToArrayAsync();
        var offers = await db
            .SupplierOffers.AsNoTracking()
            .Where(x => x.Id == seed.OfferId)
            .Select(x => new
            {
                x.Id,
                x.SupplierId,
                x.ProductSkuId,
                x.CurrencyCode,
                x.UnitPrice,
                x.AvailableQuantity,
                x.Status,
                x.Version,
            })
            .ToArrayAsync();
        var revisions = await db
            .SupplierOfferRevisions.AsNoTracking()
            .Where(x => x.SupplierOfferId == seed.OfferId)
            .Select(x => new
            {
                x.Id,
                x.SupplierOfferId,
                x.Revision,
                x.ProductSkuId,
                x.SkuSnapshot,
                x.ProductNameSnapshot,
                x.UnitNameSnapshot,
                x.CurrencyCode,
                x.UnitPrice,
                x.AvailableQuantity,
                x.Status,
                x.ActorId,
                x.ChangedAtUtc,
            })
            .ToArrayAsync();
        return JsonSerializer.Serialize(
            new
            {
                proposals,
                products,
                variants,
                skus,
                offers,
                revisions,
            }
        );
    }

    private static async Task VerifyMigrationHistoryAndSchemaAsync(DbContextOptions<ApplicationDbContext> options)
    {
        await using var db = new ApplicationDbContext(options);
        var applied = await db.Database.GetAppliedMigrationsAsync();
        Assert.Contains(PreviousMigration, applied);
        Assert.Contains(ProposalLinesMigration, applied);

        await using var connection = (NpgsqlConnection)db.Database.GetDbConnection();
        await connection.OpenAsync();
        await using (
            var table = new NpgsqlCommand(
                "SELECT to_regclass('public.\"SupplierProposalLines\"') IS NOT NULL",
                connection
            )
        )
            Assert.True((bool)(await table.ExecuteScalarAsync())!);

        await using (
            var checks = new NpgsqlCommand(
                """
                SELECT conname FROM pg_constraint AS c
                JOIN pg_class AS t ON t.oid = c.conrelid
                JOIN pg_namespace AS n ON n.oid = t.relnamespace
                WHERE n.nspname = 'public' AND t.relname = 'SupplierProposalLines' AND c.contype = 'c'
                """,
                connection
            )
        )
        {
            await using var reader = await checks.ExecuteReaderAsync();
            var found = new HashSet<string>(StringComparer.Ordinal);
            while (await reader.ReadAsync())
                found.Add(reader.GetString(0));
            Assert.Contains("CK_SupplierProposalLines_ProposedQuantity", found);
            Assert.Contains("CK_SupplierProposalLines_UnitPrice", found);
            Assert.Contains("CK_SupplierProposalLines_MinimumQuantity", found);
            Assert.Contains("CK_SupplierProposalLines_AvailableQuantity", found);
        }

        await using (
            var foreignKeys = new NpgsqlCommand(
                """
                SELECT c.conname, source_table.relname, source_column.attname, target_table.relname, target_column.attname, c.confdeltype::text
                FROM pg_constraint AS c
                JOIN pg_class AS source_table ON source_table.oid = c.conrelid
                JOIN pg_namespace AS source_schema ON source_schema.oid = source_table.relnamespace
                JOIN pg_class AS target_table ON target_table.oid = c.confrelid
                JOIN pg_namespace AS target_schema ON target_schema.oid = target_table.relnamespace
                JOIN pg_attribute AS source_column ON source_column.attrelid = c.conrelid AND source_column.attnum = c.conkey[1]
                JOIN pg_attribute AS target_column ON target_column.attrelid = c.confrelid AND target_column.attnum = c.confkey[1]
                WHERE c.contype = 'f' AND source_schema.nspname = 'public' AND target_schema.nspname = 'public'
                  AND source_table.relname = 'SupplierProposalLines'
                """,
                connection
            )
        )
        {
            await using var reader = await foreignKeys.ExecuteReaderAsync();
            var found = new HashSet<string>(StringComparer.Ordinal);
            while (await reader.ReadAsync())
                found.Add(
                    $"{reader.GetString(0)}|{reader.GetString(1)}.{reader.GetString(2)}|{reader.GetString(3)}.{reader.GetString(4)}|{reader.GetString(5)}"
                );
            Assert.Contains(
                "FK_SupplierProposalLines_Proposal|SupplierProposalLines.SupplierProposalId|SupplierProposals.Id|c",
                found
            );
            Assert.Contains(
                "FK_SupplierProposalLines_ProductSku|SupplierProposalLines.ProductSkuId|ProductSkus.Id|r",
                found
            );
        }

        await using (
            var index = new NpgsqlCommand(
                """
                SELECT indexdef FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'SupplierProposalLines'
                  AND indexname = 'IX_SupplierProposalLines_SupplierProposalId_ProductSkuId'
                """,
                connection
            )
        )
            Assert.Contains("UNIQUE", (string)(await index.ExecuteScalarAsync())!, StringComparison.OrdinalIgnoreCase);
    }

    private static async Task VerifyProposalLinePersistenceAsync(
        DbContextOptions<ApplicationDbContext> options,
        SeedIds seed
    )
    {
        var line = new SupplierProposalLine
        {
            SupplierProposalId = seed.ProposalId,
            ProductSkuId = seed.ProductSkuId,
            SkuSnapshot = "PROP-MIGRATION-SKU",
            ProductNameSnapshot = "Migration Product",
            UnitNameSnapshot = "Each",
            ProposedOrderQuantity = 7,
            UnitPrice = 17.25m,
            MinimumOrderQuantity = 2,
            AvailableQuantity = 8.500m,
        };
        await using (var db = new ApplicationDbContext(options))
        {
            db.SupplierProposalLines.Add(line);
            await db.SaveChangesAsync();
        }
        await using var read = new ApplicationDbContext(options);
        var persisted = await read
            .SupplierProposalLines.AsNoTracking()
            .Include(x => x.Proposal)
            .SingleAsync(x => x.Id == line.Id);
        Assert.Equal(seed.ProposalId, persisted.SupplierProposalId);
        Assert.Equal(seed.SupplierId, persisted.Proposal.SupplierId);
        Assert.Equal(seed.ProductSkuId, persisted.ProductSkuId);
        Assert.Equal(7, persisted.ProposedOrderQuantity);
        Assert.Equal(17.25m, persisted.UnitPrice);
        Assert.Equal(2, persisted.MinimumOrderQuantity);
        Assert.Equal(8.500m, persisted.AvailableQuantity);
    }

    private sealed record SeedIds(
        Guid ProposalId,
        string SupplierId,
        string BuyerId,
        Guid ProductId,
        Guid VariantId,
        Guid ProductSkuId,
        Guid OfferId
    );
}
