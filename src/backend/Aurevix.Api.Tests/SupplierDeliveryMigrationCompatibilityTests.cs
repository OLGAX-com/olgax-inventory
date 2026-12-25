using System.Text.Json;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Admin.Access;
using Aurevix.Api.Modules.Admin.MasterData;
using Aurevix.Api.Modules.Purchasing.Orders;
using Aurevix.Api.Modules.Supplier;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class SupplierDeliveryMigrationCompatibilityTests
{
    private const string PreviousMigration = "20261217021000_AddSharedChatClearCursor";
    private const string DeliveryNoteMigration = "20261220093824_SupplierDeliveryNotes";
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
    public async Task DeliveryNoteMigrationPreservesHistoricalDataAndEnforcesRelationshipsAndConcurrency()
    {
        var rootConnectionString = Environment.GetEnvironmentVariable("AUREVIX_TEST_POSTGRES_CONNECTION")!;
        var root = new NpgsqlConnectionStringBuilder(rootConnectionString);
        Assert.Equal("127.0.0.1", root.Host);
        Assert.Equal(55432, root.Port);

        await using var admin = new NpgsqlConnection(rootConnectionString);
        await admin.OpenAsync();
        await VerifyExpectedDataDirectoryAsync(admin);

        var databaseName = "aurevix_supplier_migration_verify_" + Guid.NewGuid().ToString("N");
        Assert.Matches("^aurevix_supplier_migration_verify_[a-f0-9]{32}$", databaseName);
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
            var before = await CaptureExistingRowsAsync(options);

            await using (var upgraded = new ApplicationDbContext(options))
                await upgraded.Database.MigrateAsync(DeliveryNoteMigration);

            Assert.Equal(before, await CaptureExistingRowsAsync(options));
            await VerifyMigrationHistoryAndSchemaAsync(options);
            await VerifyDeliveryNotePersistenceAndConcurrentLimitAsync(options, seed);
        }
        finally
        {
            // The generated identifier is the only database this invocation may drop.
            Assert.Matches("^aurevix_supplier_migration_verify_[a-f0-9]{32}$", databaseName);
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
        var supplierId = "supplier-migration-verify";
        var buyerId = "buyer-migration-verify";
        var warehouseManagerId = "warehouse-migration-verify";
        var locationId = Guid.NewGuid();
        var purchaseOrderId = Guid.NewGuid();
        var revisionId = Guid.NewGuid();
        var revisionLineId = Guid.NewGuid();
        var now = DateTimeOffset.UtcNow;

        var supplier = User(supplierId, "Supplier Migration Verification");
        var buyer = User(buyerId, "Purchasing Migration Verification");
        var warehouseManager = User(warehouseManagerId, "Warehouse Migration Verification");
        var location = new Location
        {
            Id = locationId,
            Code = "WH-MIG",
            NormalizedCode = "WH-MIG",
            Name = "Migration Warehouse",
            NormalizedName = "MIGRATION WAREHOUSE",
            Type = "Warehouse",
            Status = "Active",
            Version = 1,
        };
        var orderLine = new PurchaseOrderLine
        {
            Id = Guid.NewGuid(),
            PurchaseOrderId = purchaseOrderId,
            ProductId = "sku-migration-verify",
            ProductCodeSnapshot = "MIG-SKU",
            ProductNameSnapshot = "Migration Test Product",
            UnitSnapshot = "Each",
            Quantity = 10,
        };
        var revisionLine = new PurchaseOrderRevisionLine
        {
            Id = revisionLineId,
            PurchaseOrderRevisionId = revisionId,
            LineNumber = 1,
            ProductId = "sku-migration-verify",
            ProductCodeSnapshot = "MIG-SKU",
            ProductNameSnapshot = "Migration Test Product",
            UnitSnapshot = "Each",
            Quantity = 10,
        };
        var order = new PurchaseOrder
        {
            Id = purchaseOrderId,
            Reference = "PO-MIGRATION-VERIFY",
            Status = PurchaseOrder.DraftStatus,
            SupplierId = supplierId,
            SupplierNameSnapshot = supplier.UserName!,
            WarehouseId = locationId.ToString(),
            WarehouseNameSnapshot = location.Name,
            CreatedByUserId = buyerId,
            CreatedAtUtc = now,
            UpdatedAtUtc = now,
            Revision = 1,
            Lines = [orderLine],
        };
        var revision = new PurchaseOrderRevision
        {
            Id = revisionId,
            PurchaseOrderId = purchaseOrderId,
            PurchaseOrder = order,
            Reference = order.Reference,
            Revision = 1,
            Status = PurchaseOrder.DraftStatus,
            SupplierId = supplierId,
            SupplierNameSnapshot = supplier.UserName!,
            WarehouseId = locationId.ToString(),
            WarehouseNameSnapshot = location.Name,
            OrderCreatedAtUtc = now,
            CreatedByUserId = buyerId,
            ChangedByUserId = buyerId,
            ChangedByUsernameSnapshot = buyer.UserName!,
            ChangedAtUtc = now,
            Lines = [revisionLine],
        };
        order.Revisions = [revision];

        var supplierOrder = new SupplierOrder
        {
            PurchaseOrderId = purchaseOrderId,
            RevisionId = revisionId,
            Revision = revision,
            SupplierId = supplierId,
            BuyerId = buyerId,
            WarehouseCode = location.Code,
            IssuedAt = now,
            Response = "Accepted",
            Shipment = "In Transit",
            Version = 1,
        };
        var receipt = new WarehouseGoodsReceipt
        {
            Id = Guid.NewGuid(),
            WarehouseCode = location.Code,
            ReceiptCode = "RCV-MIGRATION-VERIFY",
            LinkedReference = "LEGACY-WAREHOUSE-RECEIPT",
            SupplierName = supplier.UserName!,
            ItemsSummary = "Migration Existing Warehouse Item",
            QuantitiesSummary = "3 units",
            TotalReceivedQty = 3,
            ReceivedDateLabel = "20 Dec 2026",
            ReceivedBy = warehouseManager.UserName!,
            Status = "Partially Received",
            ReceivedAtUtc = now.AddMinutes(-3),
            Lines =
            [
                new WarehouseGoodsReceiptLine
                {
                    Id = Guid.NewGuid(),
                    Sku = "LEGACY-SKU",
                    ProductName = "Legacy Warehouse Product",
                    OrderedQty = 10,
                    ReceivedQty = 3,
                },
            ],
        };

        await using var db = new ApplicationDbContext(options);
        db.Users.AddRange(supplier, buyer, warehouseManager);
        db.SupplierProfiles.Add(
            new SupplierProfile
            {
                UserId = supplierId,
                Company = "Migration Supplier Co",
                Version = 4,
            }
        );
        db.Locations.Add(location);
        db.UserLocationAssignments.Add(
            new UserLocationAssignment
            {
                UserId = warehouseManagerId,
                LocationId = locationId,
                AssignedAtUtc = now,
            }
        );
        db.PurchaseOrders.Add(order);
        db.SupplierOrders.Add(supplierOrder);
        db.SupplierOrderPrices.Add(
            new SupplierOrderPrice
            {
                RevisionLineId = revisionLineId,
                OrderId = purchaseOrderId,
                UnitPrice = 25.50m,
            }
        );
        db.WarehouseGoodsReceipts.Add(receipt);
        db.SupplierEvents.Add(
            new SupplierEvent
            {
                SupplierId = supplierId,
                BuyerId = buyerId,
                Kind = "Purchase order",
                Reference = order.Reference,
                Status = "Accepted",
                Text = "Seeded historical Supplier/Purchasing record",
                At = now,
            }
        );
        await db.SaveChangesAsync();
        return new SeedIds(purchaseOrderId, revisionLineId);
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

    private static async Task<string> CaptureExistingRowsAsync(DbContextOptions<ApplicationDbContext> options)
    {
        await using var db = new ApplicationDbContext(options);
        var users = await db
            .Users.AsNoTracking()
            .OrderBy(x => x.Id)
            .Select(x => new
            {
                x.Id,
                x.UserName,
                x.NormalizedUserName,
                x.Email,
                x.NormalizedEmail,
                x.FullName,
                x.EmailConfirmed,
            })
            .ToArrayAsync();
        var profiles = await db
            .SupplierProfiles.AsNoTracking()
            .OrderBy(x => x.UserId)
            .Select(x => new
            {
                x.UserId,
                x.Company,
                x.Theme,
                x.Notifications,
                x.Version,
            })
            .ToArrayAsync();
        var locations = await db
            .Locations.AsNoTracking()
            .OrderBy(x => x.Id)
            .Select(x => new
            {
                x.Id,
                x.Code,
                x.Name,
                x.Type,
                x.Status,
                x.Version,
            })
            .ToArrayAsync();
        var assignments = await db
            .UserLocationAssignments.AsNoTracking()
            .OrderBy(x => x.UserId)
            .Select(x => new
            {
                x.UserId,
                x.LocationId,
                x.AssignedAtUtc,
            })
            .ToArrayAsync();
        var orders = await db
            .PurchaseOrders.AsNoTracking()
            .OrderBy(x => x.Id)
            .Select(x => new
            {
                x.Id,
                x.Reference,
                x.Status,
                x.CreatedByUserId,
                x.Revision,
            })
            .ToArrayAsync();
        var revisions = await db
            .PurchaseOrderRevisions.AsNoTracking()
            .OrderBy(x => x.Id)
            .Select(x => new
            {
                x.Id,
                x.PurchaseOrderId,
                x.Reference,
                x.Revision,
                x.SupplierId,
                x.WarehouseId,
                x.CreatedByUserId,
                x.ChangedByUserId,
            })
            .ToArrayAsync();
        var revisionLines = await db
            .PurchaseOrderRevisionLines.AsNoTracking()
            .OrderBy(x => x.Id)
            .Select(x => new
            {
                x.Id,
                x.PurchaseOrderRevisionId,
                x.LineNumber,
                x.ProductCodeSnapshot,
                x.Quantity,
            })
            .ToArrayAsync();
        var supplierOrders = await db
            .SupplierOrders.AsNoTracking()
            .OrderBy(x => x.PurchaseOrderId)
            .Select(x => new
            {
                x.PurchaseOrderId,
                x.RevisionId,
                x.SupplierId,
                x.BuyerId,
                x.WarehouseCode,
                x.Response,
                x.Shipment,
                x.Version,
            })
            .ToArrayAsync();
        var prices = await db
            .SupplierOrderPrices.AsNoTracking()
            .OrderBy(x => x.RevisionLineId)
            .Select(x => new
            {
                x.RevisionLineId,
                x.OrderId,
                x.UnitPrice,
            })
            .ToArrayAsync();
        var receipts = await db
            .WarehouseGoodsReceipts.AsNoTracking()
            .OrderBy(x => x.Id)
            .Select(x => new
            {
                x.Id,
                x.WarehouseCode,
                x.ReceiptCode,
                x.LinkedReference,
                x.Status,
                x.TotalReceivedQty,
            })
            .ToArrayAsync();
        var receiptLines = await db
            .WarehouseGoodsReceiptLines.AsNoTracking()
            .OrderBy(x => x.Id)
            .Select(x => new
            {
                x.Id,
                x.GoodsReceiptId,
                x.Sku,
                x.OrderedQty,
                x.ReceivedQty,
            })
            .ToArrayAsync();
        var events = await db
            .SupplierEvents.AsNoTracking()
            .OrderBy(x => x.Id)
            .Select(x => new
            {
                x.Id,
                x.SupplierId,
                x.BuyerId,
                x.Kind,
                x.Reference,
                x.Status,
                x.Text,
            })
            .ToArrayAsync();
        return JsonSerializer.Serialize(
            new
            {
                users,
                profiles,
                locations,
                assignments,
                orders,
                revisions,
                revisionLines,
                supplierOrders,
                prices,
                receipts,
                receiptLines,
                events,
            }
        );
    }

    private static async Task VerifyMigrationHistoryAndSchemaAsync(DbContextOptions<ApplicationDbContext> options)
    {
        await using var db = new ApplicationDbContext(options);
        var applied = await db.Database.GetAppliedMigrationsAsync();
        Assert.Contains(PreviousMigration, applied);
        Assert.Contains(DeliveryNoteMigration, applied);

        await using var connection = (NpgsqlConnection)db.Database.GetDbConnection();
        await connection.OpenAsync();
        await using (
            var tables = new NpgsqlCommand(
                """
                SELECT table_name FROM information_schema.tables
                WHERE table_schema = 'public' AND table_name = ANY(@names)
                """,
                connection
            )
        )
        {
            tables.Parameters.AddWithValue("names", new[] { "SupplierDeliveryNotes", "SupplierDeliveryNoteLines" });
            await using var reader = await tables.ExecuteReaderAsync();
            var found = new HashSet<string>(StringComparer.Ordinal);
            while (await reader.ReadAsync())
                found.Add(reader.GetString(0));
            Assert.Equal(2, found.Count);
        }

        await using (
            var constraints = new NpgsqlCommand(
                """
                SELECT constraint_row.conname
                FROM pg_constraint AS constraint_row
                JOIN pg_class AS source_table ON source_table.oid = constraint_row.conrelid
                JOIN pg_namespace AS source_schema ON source_schema.oid = source_table.relnamespace
                WHERE source_schema.nspname = 'public'
                  AND source_table.relname = ANY(@tables)
                  AND constraint_row.contype = 'c'
                """,
                connection
            )
        )
        {
            constraints.Parameters.AddWithValue(
                "tables",
                new[] { "SupplierDeliveryNotes", "SupplierDeliveryNoteLines" }
            );
            await using var reader = await constraints.ExecuteReaderAsync();
            var found = new HashSet<string>(StringComparer.Ordinal);
            while (await reader.ReadAsync())
                found.Add(reader.GetString(0));
            Assert.Contains("CK_SupplierDeliveryNotes_Reference", found);
            Assert.Contains("CK_SupplierDeliveryNoteLines_Quantity", found);
        }

        await using (
            var foreignKeysCommand = new NpgsqlCommand(
                """
                SELECT source_table.relname,
                       ARRAY(
                           SELECT source_column.attname::text
                           FROM unnest(constraint_row.conkey) WITH ORDINALITY AS source_key(attnum, ordinality)
                           JOIN pg_attribute AS source_column
                             ON source_column.attrelid = constraint_row.conrelid
                            AND source_column.attnum = source_key.attnum
                           ORDER BY source_key.ordinality
                       ) AS source_columns,
                       target_table.relname,
                       ARRAY(
                           SELECT target_column.attname::text
                           FROM unnest(constraint_row.confkey) WITH ORDINALITY AS target_key(attnum, ordinality)
                           JOIN pg_attribute AS target_column
                             ON target_column.attrelid = constraint_row.confrelid
                            AND target_column.attnum = target_key.attnum
                           ORDER BY target_key.ordinality
                       ) AS target_columns,
                       constraint_row.confdeltype::text
                FROM pg_constraint AS constraint_row
                JOIN pg_class AS source_table ON source_table.oid = constraint_row.conrelid
                JOIN pg_namespace AS source_schema ON source_schema.oid = source_table.relnamespace
                JOIN pg_class AS target_table ON target_table.oid = constraint_row.confrelid
                JOIN pg_namespace AS target_schema ON target_schema.oid = target_table.relnamespace
                WHERE constraint_row.contype = 'f'
                  AND source_schema.nspname = 'public'
                  AND target_schema.nspname = 'public'
                  AND source_table.relname = ANY(@tables)
                """,
                connection
            )
        )
        {
            foreignKeysCommand.Parameters.AddWithValue(
                "tables",
                new[] { "SupplierDeliveryNotes", "SupplierDeliveryNoteLines" }
            );
            await using var reader = await foreignKeysCommand.ExecuteReaderAsync();
            var found = new List<ForeignKeyMetadata>();
            while (await reader.ReadAsync())
                found.Add(
                    new ForeignKeyMetadata(
                        reader.GetString(0),
                        reader.GetFieldValue<string[]>(1),
                        reader.GetString(2),
                        reader.GetFieldValue<string[]>(3),
                        reader.GetString(4)
                    )
                );

            Assert.Contains(found, foreignKey =>
                MatchesForeignKey(
                    foreignKey,
                    "SupplierDeliveryNotes",
                    ["PurchaseOrderId"],
                    "SupplierOrders",
                    ["PurchaseOrderId"],
                    "r"
                )
            );
            Assert.Contains(found, foreignKey =>
                MatchesForeignKey(
                    foreignKey,
                    "SupplierDeliveryNoteLines",
                    ["RevisionLineId"],
                    "PurchaseOrderRevisionLines",
                    ["Id"],
                    "r"
                )
            );
            Assert.Contains(found, foreignKey =>
                MatchesForeignKey(
                    foreignKey,
                    "SupplierDeliveryNoteLines",
                    ["DeliveryNoteId"],
                    "SupplierDeliveryNotes",
                    ["Id"],
                    "c"
                )
            );
        }

        await using (
            var indexes = new NpgsqlCommand(
                """
                SELECT indexname, indexdef FROM pg_indexes
                WHERE schemaname = 'public' AND tablename IN ('SupplierDeliveryNotes', 'SupplierDeliveryNoteLines')
                """,
                connection
            )
        )
        {
            await using var reader = await indexes.ExecuteReaderAsync();
            var found = new Dictionary<string, string>(StringComparer.Ordinal);
            while (await reader.ReadAsync())
                found.Add(reader.GetString(0), reader.GetString(1));
            Assert.Contains("IX_SupplierDeliveryNotes_Reference", found.Keys);
            Assert.Contains("UNIQUE", found["IX_SupplierDeliveryNotes_Reference"], StringComparison.OrdinalIgnoreCase);
            Assert.Contains("IX_SupplierDeliveryNoteLines_DeliveryNoteId_RevisionLineId", found.Keys);
            Assert.Contains(
                "UNIQUE",
                found["IX_SupplierDeliveryNoteLines_DeliveryNoteId_RevisionLineId"],
                StringComparison.OrdinalIgnoreCase
            );
        }
    }

    private static async Task VerifyDeliveryNotePersistenceAndConcurrentLimitAsync(
        DbContextOptions<ApplicationDbContext> options,
        SeedIds seed
    )
    {
        var initial = new SupplierDeliveryNote
        {
            Id = Guid.NewGuid(),
            PurchaseOrderId = seed.PurchaseOrderId,
            Reference = "DN-MIGRATION-VERIFY-1",
            IssuedAt = DateTimeOffset.UtcNow,
            SupplierName = "supplier-migration-verify",
            WarehouseName = "Migration Warehouse",
            Lines =
            [
                new SupplierDeliveryNoteLine
                {
                    Id = Guid.NewGuid(),
                    RevisionLineId = seed.RevisionLineId,
                    Sku = "MIG-SKU",
                    ProductName = "Migration Test Product",
                    Unit = "Each",
                    Quantity = 2,
                },
            ],
        };
        await using (var db = new ApplicationDbContext(options))
        {
            db.SupplierDeliveryNotes.Add(initial);
            await db.SaveChangesAsync();
        }
        await using (var read = new ApplicationDbContext(options))
        {
            var persisted = await read
                .SupplierDeliveryNotes.AsNoTracking()
                .Include(x => x.Lines)
                .SingleAsync(x => x.Id == initial.Id);
            Assert.Equal(seed.PurchaseOrderId, persisted.PurchaseOrderId);
            Assert.Equal("DN-MIGRATION-VERIFY-1", persisted.Reference);
            Assert.Equal(seed.RevisionLineId, Assert.Single(persisted.Lines).RevisionLineId);
            Assert.Equal(2, persisted.Lines[0].Quantity);
        }

        await using var first = new ApplicationDbContext(options);
        await using var second = new ApplicationDbContext(options);
        var firstOrder = await first.SupplierOrders.SingleAsync(x => x.PurchaseOrderId == seed.PurchaseOrderId);
        var secondOrder = await second.SupplierOrders.SingleAsync(x => x.PurchaseOrderId == seed.PurchaseOrderId);
        Assert.Equal(firstOrder.Version, secondOrder.Version);
        var alreadyDocumented = await first
            .SupplierDeliveryNoteLines.Where(x => x.DeliveryNote.PurchaseOrderId == seed.PurchaseOrderId)
            .SumAsync(x => x.Quantity);
        var ordered = await first
            .PurchaseOrderRevisionLines.Where(x => x.Id == seed.RevisionLineId)
            .Select(x => x.Quantity)
            .SingleAsync();
        var concurrentQuantity = ordered - alreadyDocumented;
        Assert.True(concurrentQuantity > 0);
        StageNote(first, firstOrder, seed.RevisionLineId, concurrentQuantity, "DN-MIGRATION-RACE-A");
        StageNote(second, secondOrder, seed.RevisionLineId, concurrentQuantity, "DN-MIGRATION-RACE-B");

        var outcomes = await Task.WhenAll(SaveUnlessStaleAsync(first), SaveUnlessStaleAsync(second));
        Assert.Single(outcomes, saved => saved);
        await using var verify = new ApplicationDbContext(options);
        var documentedTotal = await verify
            .SupplierDeliveryNoteLines.Where(x => x.DeliveryNote.PurchaseOrderId == seed.PurchaseOrderId)
            .SumAsync(x => x.Quantity);
        Assert.Equal(ordered, documentedTotal);
        Assert.True(documentedTotal <= ordered);
    }

    private static void StageNote(
        ApplicationDbContext db,
        SupplierOrder order,
        Guid revisionLineId,
        int quantity,
        string reference
    )
    {
        order.Version++;
        db.SupplierDeliveryNotes.Add(
            new SupplierDeliveryNote
            {
                Id = Guid.NewGuid(),
                PurchaseOrderId = order.PurchaseOrderId,
                Reference = reference,
                IssuedAt = DateTimeOffset.UtcNow,
                SupplierName = "supplier-migration-verify",
                WarehouseName = "Migration Warehouse",
                Lines =
                [
                    new SupplierDeliveryNoteLine
                    {
                        Id = Guid.NewGuid(),
                        RevisionLineId = revisionLineId,
                        Sku = "MIG-SKU",
                        ProductName = "Migration Test Product",
                        Unit = "Each",
                        Quantity = quantity,
                    },
                ],
            }
        );
    }

    private static async Task<bool> SaveUnlessStaleAsync(ApplicationDbContext db)
    {
        try
        {
            await db.SaveChangesAsync();
            return true;
        }
        catch (DbUpdateConcurrencyException)
        {
            return false;
        }
    }

    private static bool MatchesForeignKey(
        ForeignKeyMetadata actual,
        string sourceTable,
        string[] sourceColumns,
        string targetTable,
        string[] targetColumns,
        string deleteAction
    ) =>
        actual.SourceTable == sourceTable
        && actual.SourceColumns.SequenceEqual(sourceColumns)
        && actual.TargetTable == targetTable
        && actual.TargetColumns.SequenceEqual(targetColumns)
        && actual.DeleteAction == deleteAction;

    private sealed record ForeignKeyMetadata(
        string SourceTable,
        string[] SourceColumns,
        string TargetTable,
        string[] TargetColumns,
        string DeleteAction
    );

    private sealed record SeedIds(Guid PurchaseOrderId, Guid RevisionLineId);
}
