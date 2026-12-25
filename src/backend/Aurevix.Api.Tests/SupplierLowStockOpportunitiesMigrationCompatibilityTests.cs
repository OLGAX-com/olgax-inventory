using System.Text.Json;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Admin.MasterData;
using Aurevix.Api.Modules.Purchasing.Opportunities;
using Aurevix.Api.Modules.Purchasing.Orders;
using Aurevix.Api.Modules.Supplier;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class SupplierLowStockOpportunitiesMigrationCompatibilityTests
{
    private const string PreviousMigration = "20261220113207_SupplierProposalLines";
    private const string NewMigration = "20261220123656_SupplierLowStockOpportunities";
    private const string ExpectedDataDirectory = "aurevix-pg-utf8-4701b7ad3cc54829a9cda3c8167fc6a1";

    private sealed class GuardedFactAttribute : FactAttribute
    {
        public GuardedFactAttribute()
        {
            if (Environment.GetEnvironmentVariable("AUREVIX_SUPPLIER_MIGRATION_VERIFY") != "1")
                Skip =
                    "Set AUREVIX_SUPPLIER_MIGRATION_VERIFY=1 to run the guarded local PostgreSQL migration verification.";
            else if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("AUREVIX_TEST_POSTGRES_CONNECTION")))
                Skip = "AUREVIX_TEST_POSTGRES_CONNECTION is unavailable; no database was created.";
        }
    }

    [GuardedFact]
    public async Task LowStockOpportunityMigrationPreservesSupplierPurchasingAndWarehouseData()
    {
        var root = new NpgsqlConnectionStringBuilder(
            Environment.GetEnvironmentVariable("AUREVIX_TEST_POSTGRES_CONNECTION")!
        );
        Assert.Equal("127.0.0.1", root.Host);
        Assert.Equal(55432, root.Port);
        await using var admin = new NpgsqlConnection(root.ConnectionString);
        await admin.OpenAsync();
        await VerifyDataDirectoryAsync(admin);

        var databaseName = "aurevix_supplier_lowstock_migration_verify_" + Guid.NewGuid().ToString("N");
        Assert.Matches("^aurevix_supplier_lowstock_migration_verify_[a-f0-9]{32}$", databaseName);
        await using (var create = new NpgsqlCommand($"CREATE DATABASE \"{databaseName}\"", admin))
            await create.ExecuteNonQueryAsync();
        try
        {
            var target = new NpgsqlConnectionStringBuilder(root.ConnectionString) { Database = databaseName };
            var options = new DbContextOptionsBuilder<ApplicationDbContext>()
                .UseNpgsql(target.ConnectionString)
                .Options;
            await using (var historical = new ApplicationDbContext(options))
                await historical.Database.MigrateAsync(PreviousMigration);
            var seed = await SeedHistoricalDataAsync(options);
            var before = await CaptureExistingDataAsync(options, seed);
            await using (var upgraded = new ApplicationDbContext(options))
                await upgraded.Database.MigrateAsync(NewMigration);
            Assert.Equal(before, await CaptureExistingDataAsync(options, seed));
            await VerifyMigrationAndSchemaAsync(options);
            await VerifyOpportunityPersistenceAsync(options, seed);
        }
        finally
        {
            Assert.Matches("^aurevix_supplier_lowstock_migration_verify_[a-f0-9]{32}$", databaseName);
            await using var drop = new NpgsqlCommand($"DROP DATABASE IF EXISTS \"{databaseName}\" WITH (FORCE)", admin);
            await drop.ExecuteNonQueryAsync();
        }
    }

    private static async Task VerifyDataDirectoryAsync(NpgsqlConnection connection)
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
            "Refusing to create a database: PostgreSQL data_directory is not the expected isolated local directory."
        );
    }

    private static async Task<SeedIds> SeedHistoricalDataAsync(DbContextOptions<ApplicationDbContext> options)
    {
        var supplierId = "supplier-lowstock-migration";
        var buyerId = "buyer-lowstock-migration";
        var now = DateTimeOffset.UtcNow;
        var category = new Category
        {
            Id = Guid.NewGuid(),
            Name = "Low Stock Migration Category",
            NormalizedName = "LOW STOCK MIGRATION CATEGORY",
            Code = "LSOMIG",
            NormalizedCode = "LSOMIG",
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
            Name = "Low Stock Migration Product",
            CategoryId = category.Id,
            Category = category,
            BaseUnitId = unit.Id,
            BaseUnit = unit,
        };
        var sku = new ProductSku
        {
            Id = Guid.NewGuid(),
            ProductId = product.Id,
            Product = product,
            Sku = "LSO-MIG-SKU",
            NormalizedSku = "LSO-MIG-SKU",
        };
        var offer = new SupplierOffer
        {
            SupplierId = supplierId,
            ProductSkuId = sku.Id,
            CurrencyCode = "LKR",
            UnitPrice = 14.25m,
            AvailableQuantity = 10m,
            Status = "Active",
            Version = 2,
            CreatedAtUtc = now.AddDays(-2),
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
                Status = "Active",
                ActorId = supplierId,
                ChangedAtUtc = now,
            }
        );
        var order = new PurchaseOrder
        {
            Id = Guid.NewGuid(),
            Reference = "PO-LSO-MIG-1",
            Status = PurchaseOrder.DraftStatus,
            SupplierId = supplierId,
            SupplierNameSnapshot = "Migration Supplier",
            WarehouseId = "warehouse-migration",
            WarehouseNameSnapshot = "Migration Warehouse",
            CreatedByUserId = buyerId,
            CreatedAtUtc = now,
            UpdatedAtUtc = now,
            Revision = 1,
            Lines =
            [
                new PurchaseOrderLine
                {
                    Id = Guid.NewGuid(),
                    ProductId = sku.Id.ToString(),
                    ProductCodeSnapshot = sku.Sku,
                    ProductNameSnapshot = product.Name,
                    UnitSnapshot = unit.Name,
                    Quantity = 5,
                },
            ],
        };
        var zone = new WarehouseZone
        {
            Id = Guid.NewGuid(),
            WarehouseCode = "WH-MIG",
            Code = "LSO",
            NormalizedCode = "LSO",
            Name = "Migration Zone",
            Category = "General",
            TotalCapacity = 20,
            Status = "Normal",
        };
        var stock = new WarehouseStockItem
        {
            Id = Guid.NewGuid(),
            WarehouseCode = zone.WarehouseCode,
            Sku = sku.Sku,
            NormalizedSku = sku.Sku,
            Name = product.Name,
            Category = category.Name,
            ZoneId = zone.Id,
            StockQty = 2,
            ReorderLevel = 8,
            UnitPriceLkr = 14.25m,
            MasterProductId = product.Id,
            MasterProductSkuId = sku.Id,
            UpdatedAtUtc = now,
        };
        await using var db = new ApplicationDbContext(options);
        db.Users.AddRange(User(supplierId), User(buyerId));
        db.AddRange(category, unit, product, sku, offer, order, zone, stock);
        await db.SaveChangesAsync();
        return new SeedIds(supplierId, buyerId, product.Id, sku.Id, offer.Id, order.Id, stock.Id);
    }

    private static ApplicationUser User(string id) =>
        new()
        {
            Id = id,
            UserName = id,
            NormalizedUserName = id.ToUpperInvariant(),
            FullName = id,
            Email = id + "@example.test",
            NormalizedEmail = (id + "@example.test").ToUpperInvariant(),
            EmailConfirmed = true,
            SecurityStamp = Guid.NewGuid().ToString(),
            ConcurrencyStamp = Guid.NewGuid().ToString(),
        };

    private static async Task<string> CaptureExistingDataAsync(
        DbContextOptions<ApplicationDbContext> options,
        SeedIds seed
    )
    {
        await using var db = new ApplicationDbContext(options);
        var sku = await db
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
                x.ActorId,
                x.UnitPrice,
                x.AvailableQuantity,
                x.Status,
            })
            .ToArrayAsync();
        var orders = await db
            .PurchaseOrders.AsNoTracking()
            .Where(x => x.Id == seed.PurchaseOrderId)
            .Select(x => new
            {
                x.Id,
                x.Reference,
                x.Status,
                x.SupplierId,
                x.WarehouseId,
                x.CreatedByUserId,
                x.Revision,
            })
            .ToArrayAsync();
        var orderLines = await db
            .PurchaseOrderLines.AsNoTracking()
            .Where(x => x.PurchaseOrderId == seed.PurchaseOrderId)
            .Select(x => new
            {
                x.Id,
                x.PurchaseOrderId,
                x.ProductId,
                x.ProductCodeSnapshot,
                x.Quantity,
            })
            .ToArrayAsync();
        var stock = await db
            .WarehouseStockItems.AsNoTracking()
            .Where(x => x.Id == seed.StockId)
            .Select(x => new
            {
                x.Id,
                x.WarehouseCode,
                x.Sku,
                x.StockQty,
                x.ReorderLevel,
                x.MasterProductId,
                x.MasterProductSkuId,
            })
            .ToArrayAsync();
        return JsonSerializer.Serialize(
            new
            {
                sku,
                offers,
                revisions,
                orders,
                orderLines,
                stock,
            }
        );
    }

    private static async Task VerifyMigrationAndSchemaAsync(DbContextOptions<ApplicationDbContext> options)
    {
        await using var db = new ApplicationDbContext(options);
        var applied = await db.Database.GetAppliedMigrationsAsync();
        Assert.Contains(PreviousMigration, applied);
        Assert.Contains(NewMigration, applied);
        await using var connection = (NpgsqlConnection)db.Database.GetDbConnection();
        await connection.OpenAsync();
        await using (
            var table = new NpgsqlCommand(
                "SELECT to_regclass('public.\"LowStockOpportunities\"') IS NOT NULL",
                connection
            )
        )
            Assert.True((bool)(await table.ExecuteScalarAsync())!);
        await using (
            var keys = new NpgsqlCommand(
                """
                SELECT source_table.relname, source_column.attname, target_table.relname, target_column.attname, c.confdeltype::text
                FROM pg_constraint c
                JOIN pg_class source_table ON source_table.oid = c.conrelid
                JOIN pg_namespace source_schema ON source_schema.oid = source_table.relnamespace
                JOIN pg_class target_table ON target_table.oid = c.confrelid
                JOIN pg_namespace target_schema ON target_schema.oid = target_table.relnamespace
                JOIN pg_attribute source_column ON source_column.attrelid = c.conrelid AND source_column.attnum = c.conkey[1]
                JOIN pg_attribute target_column ON target_column.attrelid = c.confrelid AND target_column.attnum = c.confkey[1]
                WHERE c.contype = 'f' AND source_schema.nspname = 'public' AND target_schema.nspname = 'public'
                  AND source_table.relname = 'LowStockOpportunities'
                """,
                connection
            )
        )
        {
            await using var reader = await keys.ExecuteReaderAsync();
            var found = new HashSet<string>(StringComparer.Ordinal);
            while (await reader.ReadAsync())
                found.Add(
                    $"{reader.GetString(0)}.{reader.GetString(1)}|{reader.GetString(2)}.{reader.GetString(3)}|{reader.GetString(4)}"
                );
            Assert.Contains("LowStockOpportunities.ProductSkuId|ProductSkus.Id|r", found);
            Assert.Contains("LowStockOpportunities.PurchasingManagerId|AspNetUsers.Id|r", found);
            Assert.Contains("LowStockOpportunities.SupplierId|AspNetUsers.Id|r", found);
        }
        await using (
            var checks = new NpgsqlCommand(
                """
                SELECT conname FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid
                JOIN pg_namespace n ON n.oid = t.relnamespace
                WHERE n.nspname = 'public' AND t.relname = 'LowStockOpportunities' AND c.contype = 'c'
                """,
                connection
            )
        )
        {
            await using var reader = await checks.ExecuteReaderAsync();
            var found = new HashSet<string>(StringComparer.Ordinal);
            while (await reader.ReadAsync())
                found.Add(reader.GetString(0));
            Assert.Contains("CK_LowStockOpportunities_RequiredQuantity", found);
            Assert.Contains("CK_LowStockOpportunities_Status", found);
            Assert.Contains("CK_LowStockOpportunities_Version", found);
        }
        await using var index = new NpgsqlCommand(
            """
            SELECT indexdef FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'LowStockOpportunities'
              AND indexname = 'IX_LowStockOpportunities_ProductSkuId_SupplierId'
            """,
            connection
        );
        var indexDefinition = (string)(await index.ExecuteScalarAsync())!;
        Assert.Contains("UNIQUE", indexDefinition, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("Active", indexDefinition, StringComparison.Ordinal);
    }

    private static async Task VerifyOpportunityPersistenceAsync(
        DbContextOptions<ApplicationDbContext> options,
        SeedIds seed
    )
    {
        var opportunity = new LowStockOpportunity
        {
            Id = Guid.NewGuid(),
            Reference = "LSO-MIGRATION-VERIFY",
            ProductSkuId = seed.ProductSkuId,
            PurchasingManagerId = seed.BuyerId,
            SupplierId = seed.SupplierId,
            RequiredQuantity = 11,
            CreatedAtUtc = DateTimeOffset.UtcNow,
            Status = "Active",
            Version = 1,
        };
        await using (var db = new ApplicationDbContext(options))
        {
            db.LowStockOpportunities.Add(opportunity);
            await db.SaveChangesAsync();
        }
        await using var read = new ApplicationDbContext(options);
        var persisted = await read.LowStockOpportunities.AsNoTracking().SingleAsync(x => x.Id == opportunity.Id);
        Assert.Equal(seed.ProductSkuId, persisted.ProductSkuId);
        Assert.Equal(seed.BuyerId, persisted.PurchasingManagerId);
        Assert.Equal(seed.SupplierId, persisted.SupplierId);
        Assert.Equal(11, persisted.RequiredQuantity);
        Assert.Equal("Active", persisted.Status);
    }

    private sealed record SeedIds(
        string SupplierId,
        string BuyerId,
        Guid ProductId,
        Guid ProductSkuId,
        Guid OfferId,
        Guid PurchaseOrderId,
        Guid StockId
    );
}
