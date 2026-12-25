using System.Security.Cryptography;
using System.Text;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Admin.MasterData;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Aurevix.Api.Modules.Branch;

public static class BranchSampleData
{
    public const string ManagerBranchCode = "BR-TEST-01";
    public const string StaffBranchCode = "BR-TEST-02";
    private const string SampleWarehouseCode = "SAMPLE-WH-01";
    private const string SampleNote = "[DEVELOPMENT SAMPLE] ";

    private static readonly (
        string Key,
        string Sku,
        string Name,
        string Barcode,
        string Category,
        string Size,
        int Quantity,
        int Threshold
    )[] Products =
    [
        ("coffee", "SAMPLE-COF-01", "Ceylon Coffee Beans", "4790000001017", "Grocery", "1 kg", 24, 8),
        ("oil", "SAMPLE-OIL-01", "Sunflower Cooking Oil", "4790000001024", "Grocery", "1 L", 4, 10),
        ("rice", "SAMPLE-RICE-01", "White Rice", "4790000001031", "Grocery", "5 kg", 0, 6),
        ("cleaner", "SAMPLE-CLN-01", "Lemon Dishwashing Liquid", "4790000001048", "Household", "750 ml", 17, 5),
        ("tea", "SAMPLE-TEA-01", "Ceylon Black Tea", "4790000001055", "Beverages", "500 g", 7, 8),
    ];

    public static void ValidateTarget(string environment, string? target, string connectionString, string? expectedHost)
    {
        if (
            !string.Equals(environment, "Development", StringComparison.OrdinalIgnoreCase)
            || !string.Equals(target?.Trim(), "neon-development", StringComparison.OrdinalIgnoreCase)
        )
            throw new InvalidOperationException(
                "Branch sample commands require Development and AUREVIX_DATABASE_TARGET=neon-development."
            );
        if (
            string.IsNullOrWhiteSpace(expectedHost)
            || !expectedHost.EndsWith(".neon.tech", StringComparison.OrdinalIgnoreCase)
        )
            throw new InvalidOperationException(
                "Set AUREVIX_EXPECTED_NEON_DEV_HOST to the exact Neon development hostname before running this command."
            );
        var actualHost = new NpgsqlConnectionStringBuilder(connectionString).Host?.TrimEnd('.')
            ?? throw new InvalidOperationException("Configured Neon development connection has no host.");
        var database = new NpgsqlConnectionStringBuilder(connectionString).Database;
        if (!string.Equals(actualHost, expectedHost.Trim().TrimEnd('.'), StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException(
                "Configured Neon development host does not match AUREVIX_EXPECTED_NEON_DEV_HOST."
            );
        if (
            actualHost.Contains("-pooler.", StringComparison.OrdinalIgnoreCase)
            || !string.Equals(database, "neondb", StringComparison.OrdinalIgnoreCase)
        )
            throw new InvalidOperationException(
                "Branch sample commands require the direct Neon development endpoint for database neondb."
            );
        if (
            actualHost.Contains("production", StringComparison.OrdinalIgnoreCase)
            || actualHost.Contains("prod-", StringComparison.OrdinalIgnoreCase)
        )
            throw new InvalidOperationException(
                "Production-looking Neon endpoints are not allowed for branch sample commands."
            );
    }

    public static async Task SeedAsync(ApplicationDbContext db, string requestedCode, CancellationToken ct = default)
    {
        var code = ValidateBranchCode(requestedCode);
        await using var transaction = await db.Database.BeginTransactionAsync(
            System.Data.IsolationLevel.Serializable,
            ct
        );
        var branch = await db.Locations.SingleOrDefaultAsync(
            x => x.Code == code && x.Type == "Branch" && x.Status == "Active",
            ct
        ) ?? throw new InvalidOperationException($"{code} must already exist as an active Branch location.");
        var managerId = await RoleMember(db, branch.Id, SystemRoles.BranchManager, ct);
        var staffId = await RoleMember(db, branch.Id, SystemRoles.BranchStaff, ct);
        if (code == ManagerBranchCode && (managerId == null || staffId == null))
            throw new InvalidOperationException(
                "BR-TEST-01 must already have active BranchManager and BranchStaff memberships."
            );
        var actorId = staffId ?? managerId ?? await AnyBranchMember(db, branch.Id, ct);
        await EnsureCatalogAsync(db, ct);

        var now = DateTime.UtcNow;
        foreach (var product in Products)
        {
            var skuId = Id("sku:" + product.Key);
            if (await db.BranchStocks.FindAsync([branch.Id, skuId], ct) == null)
                db.BranchStocks.Add(
                    new BranchStock
                    {
                        LocationId = branch.Id,
                        ProductSkuId = skuId,
                        Quantity = product.Quantity,
                        Threshold = product.Threshold,
                        Version = StockVersion(code, skuId),
                    }
                );
        }

        if (actorId == null)
        {
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            Console.WriteLine(
                $"Seeded inventory-only branch sample data for {code}; no member history was fabricated."
            );
            return;
        }

        AddEntry(
            db,
            branch.Id,
            code,
            "request-pending",
            staffId ?? actorId,
            "Request",
            "Pending",
            "Restock priority shelf",
            "oil",
            6,
            now.AddDays(-1)
        );
        AddEntry(
            db,
            branch.Id,
            code,
            "request-approved",
            staffId ?? actorId,
            "Request",
            "Approved",
            "Weekly replenishment",
            "coffee",
            12,
            now.AddDays(-3),
            managerId,
            now.AddDays(-2)
        );
        AddEntry(
            db,
            branch.Id,
            code,
            "request-rejected",
            staffId ?? actorId,
            "Request",
            "Rejected",
            "Duplicate request",
            "tea",
            4,
            now.AddDays(-5),
            managerId,
            now.AddDays(-4)
        );
        AddEntry(
            db,
            branch.Id,
            code,
            "damage",
            actorId,
            "Damage",
            "Pending",
            "Sample: damaged packaging on shelf",
            "cleaner",
            1,
            now.AddHours(-8)
        );
        AddEntry(
            db,
            branch.Id,
            code,
            "expiry",
            actorId,
            "Expiry",
            "Pending",
            "Sample: expired batch found during count",
            "tea",
            2,
            now.AddDays(-1)
        );
        AddEntry(
            db,
            branch.Id,
            code,
            "near-expiry",
            actorId,
            "Near expiry",
            "Pending",
            "Sample: batch expires within 30 days",
            "coffee",
            3,
            now.AddDays(-2)
        );
        AddEntry(
            db,
            branch.Id,
            code,
            "count-1",
            actorId,
            "Count",
            "Recorded",
            "Sample opening count",
            "coffee",
            24,
            now.AddDays(-7)
        );
        AddEntry(
            db,
            branch.Id,
            code,
            "count-2",
            actorId,
            "Count",
            "Recorded",
            "Sample stock adjustment",
            "oil",
            -2,
            now.AddDays(-4)
        );
        AddEntry(
            db,
            branch.Id,
            code,
            "count-3",
            actorId,
            "Count",
            "Recorded",
            "Sample goods received",
            "rice",
            12,
            now.AddDays(-10)
        );
        AddEntry(
            db,
            branch.Id,
            code,
            "count-4",
            actorId,
            "Count",
            "Recorded",
            "Sample damaged stock removal",
            "cleaner",
            -1,
            now.AddDays(-12)
        );
        AddEntry(
            db,
            branch.Id,
            code,
            "report-inventory",
            actorId,
            "Report export",
            "Requested",
            "Sample: Inventory - CSV",
            null,
            0,
            now.AddDays(-2)
        );
        AddEntry(
            db,
            branch.Id,
            code,
            "report-low-stock",
            actorId,
            "Report export",
            "Requested",
            "Sample: Low stock - CSV",
            null,
            0,
            now.AddDays(-6)
        );

        if (code == ManagerBranchCode && managerId != null && staffId != null)
        {
            AddEntry(
                db,
                branch.Id,
                code,
                "task-pending",
                managerId,
                "Task",
                "Pending",
                "Sample: verify the front display count",
                null,
                0,
                now.AddHours(-3),
                recipientId: staffId
            );
            AddEntry(
                db,
                branch.Id,
                code,
                "task-completed",
                managerId,
                "Task",
                "Completed",
                "Sample: weekly shelf check completed",
                null,
                0,
                now.AddDays(-2),
                staffId,
                now.AddDays(-1),
                staffId
            );
            AddEntry(
                db,
                branch.Id,
                code,
                "message-manager",
                managerId,
                "Message",
                "Sent",
                "Sample: please confirm today's count",
                null,
                0,
                now.AddHours(-2),
                recipientId: staffId
            );
            AddEntry(
                db,
                branch.Id,
                code,
                "message-staff",
                staffId,
                "Message",
                "Sent",
                "Sample: count is complete",
                null,
                0,
                now.AddHours(-1),
                recipientId: managerId
            );
        }

        var warehouse = await db
            .Locations.Where(x => x.Type == "Warehouse" && x.Status == "Active")
            .OrderBy(x => x.Code)
            .Select(x => (Guid?)x.Id)
            .FirstOrDefaultAsync(ct);
        if (warehouse == null && code == ManagerBranchCode)
            warehouse = await EnsureSampleWarehouseAsync(db, ct);
        if (code == ManagerBranchCode && warehouse != null)
            AddEntry(
                db,
                branch.Id,
                code,
                "warehouse-request",
                managerId ?? actorId,
                "Warehouse request",
                "Pending",
                "Sample warehouse replenishment",
                "rice",
                20,
                now.AddDays(-2),
                destinationId: warehouse,
                requestGroupId: Id("group:" + code + ":warehouse-request")
            );
        if (code == ManagerBranchCode && managerId != null && staffId != null)
        {
            AddEntry(
                db,
                branch.Id,
                code,
                "notification-manager",
                staffId,
                "Notification",
                "Unread",
                "Sample notification: a branch request needs manager review",
                null,
                0,
                now.AddMinutes(-20),
                recipientId: managerId
            );
            AddEntry(
                db,
                branch.Id,
                code,
                "notification-staff",
                managerId,
                "Notification",
                "Unread",
                "Sample notification: your request was reviewed",
                null,
                0,
                now.AddMinutes(-10),
                recipientId: staffId
            );
        }

        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        Console.WriteLine($"Seeded branch sample data for {code}.");
    }

    public sealed record ResetPreview(
        string BranchCode,
        int EligibleEntries,
        int PreservedEntries,
        int EligibleStocks,
        int PreservedStocks,
        int CatalogProductsEligible,
        int CatalogProductsReferenced
    );

    public static async Task<ResetPreview> ResetAsync(
        ApplicationDbContext db,
        string requestedCode,
        bool dryRun,
        CancellationToken ct = default
    )
    {
        var code = ValidateBranchCode(requestedCode);
        var branch = await db.Locations.SingleOrDefaultAsync(x => x.Code == code && x.Type == "Branch", ct)
            ?? throw new InvalidOperationException($"{code} does not exist as a Branch location.");
        var ids = EntryIds(code);
        var allEntries = await db
            .BranchEntries.Where(x => x.LocationId == branch.Id && ids.Contains(x.Id))
            .ToListAsync(ct);
        var eligibleEntries = allEntries.Where(x => IsUnmodifiedSeedEntry(x, code)).ToArray();
        var preservedEntries = allEntries.Except(eligibleEntries).ToArray();
        var allStocks = new List<BranchStock>();
        foreach (var product in Products)
        {
            var stock = await db.BranchStocks.FindAsync([branch.Id, Id("sku:" + product.Key)], ct);
            if (stock != null)
                allStocks.Add(stock);
        }
        var eligibleStocks = allStocks.Where(x => x.Version == StockVersion(code, x.ProductSkuId)).ToArray();
        var preservedStocks = allStocks.Except(eligibleStocks).ToArray();
        var (eligibleCatalog, referencedCatalog) = await CatalogResetCountsAsync(db, ct);
        var preview = new ResetPreview(
            code,
            eligibleEntries.Length,
            preservedEntries.Length,
            eligibleStocks.Length,
            preservedStocks.Length,
            eligibleCatalog,
            referencedCatalog
        );
        PrintPreview(preview);
        if (dryRun)
            return preview;

        await using var transaction = await db.Database.BeginTransactionAsync(
            System.Data.IsolationLevel.Serializable,
            ct
        );
        db.BranchEntries.RemoveRange(eligibleEntries);
        db.BranchStocks.RemoveRange(eligibleStocks);
        await db.SaveChangesAsync(ct);
        await RemoveUnusedCatalogAsync(db, ct);
        await RemoveUnusedSampleWarehouseAsync(db, ct);
        await transaction.CommitAsync(ct);
        return preview;
    }

    public static async Task Run(
        WebApplication app,
        bool reset,
        string branchCode,
        bool dryRun,
        string connectionString
    )
    {
        ValidateTarget(
            app.Environment.EnvironmentName,
            app.Configuration["AUREVIX_DATABASE_TARGET"],
            connectionString,
            Environment.GetEnvironmentVariable("AUREVIX_EXPECTED_NEON_DEV_HOST")
        );

        using var scope = app.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        if (reset)
            await ResetAsync(db, branchCode, dryRun);
        else
            await SeedAsync(db, branchCode);
    }

    private static async Task EnsureCatalogAsync(ApplicationDbContext db, CancellationToken ct)
    {
        var categoryIds = new Dictionary<string, Guid>();
        var unitId = Id("unit");
        foreach (var categoryName in Products.Select(x => x.Category).Distinct())
        {
            var categoryId = Id("category:" + categoryName);
            categoryIds[categoryName] = categoryId;
            if (!await db.Categories.AnyAsync(x => x.Id == categoryId, ct))
            {
                var code = "SAMPLE-" + categoryName.ToUpperInvariant();
                if (
                    await db.Categories.AnyAsync(
                        x => x.NormalizedCode == code || x.NormalizedName == categoryName.ToUpperInvariant(),
                        ct
                    )
                )
                    throw new InvalidOperationException(
                        $"A category conflicts with the reserved sample category {categoryName}."
                    );
                db.Categories.Add(
                    new Category
                    {
                        Id = categoryId,
                        Name = categoryName,
                        NormalizedName = categoryName.ToUpperInvariant(),
                        Code = code,
                        NormalizedCode = code,
                        Description = "Fictional development fixture category",
                        Status = "Active",
                        Version = 1,
                    }
                );
            }
        }
        if (!await db.Units.AnyAsync(x => x.Id == unitId, ct))
        {
            if (
                await db.Units.AnyAsync(
                    x => x.NormalizedCode == "SAMPLE-UNIT" || x.NormalizedName == "DEVELOPMENT SAMPLE UNIT",
                    ct
                )
            )
                throw new InvalidOperationException("A unit conflicts with the reserved branch sample catalog.");
            db.Units.Add(
                new Unit
                {
                    Id = unitId,
                    Name = "Development Sample Unit",
                    NormalizedName = "DEVELOPMENT SAMPLE UNIT",
                    Code = "SAMPLE-UNIT",
                    NormalizedCode = "SAMPLE-UNIT",
                    Description = "Development-only fixture unit",
                    MeasurementType = "Count",
                    Conversion = "1",
                    Status = "Active",
                    Version = 1,
                }
            );
        }
        await db.SaveChangesAsync(ct);

        foreach (var product in Products)
        {
            var productId = Id("product:" + product.Key);
            var skuId = Id("sku:" + product.Key);
            var variantId = Id("variant:" + product.Key);
            if (!await db.Products.AnyAsync(x => x.Id == productId, ct))
            {
                if (
                    await db.ProductSkus.AnyAsync(x => x.NormalizedSku == product.Sku, ct)
                    || await db.ProductVariants.AnyAsync(x => x.Barcode == product.Barcode, ct)
                )
                    throw new InvalidOperationException($"Fixture SKU/barcode for {product.Name} is already in use.");
                db.Products.Add(
                    new Product
                    {
                        Id = productId,
                        Name = product.Name,
                        CategoryId = categoryIds[product.Category],
                        BaseUnitId = unitId,
                        Packaging = product.Size,
                        Status = "Active",
                        Version = 1,
                    }
                );
                db.ProductVariants.Add(
                    new ProductVariant
                    {
                        Id = variantId,
                        ProductId = productId,
                        Size = product.Size,
                        NormalizedSize = product.Size.ToUpperInvariant(),
                        Barcode = product.Barcode,
                    }
                );
                db.ProductSkus.Add(
                    new ProductSku
                    {
                        Id = skuId,
                        ProductId = productId,
                        VariantId = variantId,
                        Sku = product.Sku,
                        NormalizedSku = product.Sku,
                    }
                );
            }
            else if (
                !await db.ProductSkus.AnyAsync(
                    x => x.Id == skuId && x.ProductId == productId && x.Sku == product.Sku,
                    ct
                )
                || !await db.ProductVariants.AnyAsync(
                    x => x.Id == variantId && x.ProductId == productId && x.Barcode == product.Barcode,
                    ct
                )
            )
                throw new InvalidOperationException(
                    $"Reserved sample product {product.Sku} conflicts with existing data."
                );
        }
        await db.SaveChangesAsync(ct);
    }

    private static async Task<Guid> EnsureSampleWarehouseAsync(ApplicationDbContext db, CancellationToken ct)
    {
        var existing = await db.Locations.SingleOrDefaultAsync(x => x.Code == SampleWarehouseCode, ct);
        if (existing != null)
        {
            if (existing.Type != "Warehouse" || existing.Status != "Active")
                throw new InvalidOperationException($"{SampleWarehouseCode} exists but is not an active warehouse.");
            return existing.Id;
        }
        if (
            await db.Locations.AnyAsync(
                x => x.NormalizedCode == SampleWarehouseCode || x.NormalizedName == "DEVELOPMENT SAMPLE WAREHOUSE",
                ct
            )
        )
            throw new InvalidOperationException("A location conflicts with the reserved sample warehouse.");
        var warehouse = new Location
        {
            Id = Id("location:" + SampleWarehouseCode),
            Code = SampleWarehouseCode,
            NormalizedCode = SampleWarehouseCode,
            Name = "Development Sample Warehouse",
            NormalizedName = "DEVELOPMENT SAMPLE WAREHOUSE",
            Type = "Warehouse",
            Status = "Active",
            Address = "Development sample location",
            Description = "Development-only branch fixture warehouse",
            Version = 1,
        };
        db.Locations.Add(warehouse);
        await db.SaveChangesAsync(ct);
        return warehouse.Id;
    }

    private static async Task RemoveUnusedSampleWarehouseAsync(ApplicationDbContext db, CancellationToken ct)
    {
        var warehouse = await db.Locations.SingleOrDefaultAsync(
            x =>
                x.Id == Id("location:" + SampleWarehouseCode)
                && x.Code == SampleWarehouseCode
                && x.Type == "Warehouse"
                && x.Name == "Development Sample Warehouse",
            ct
        );
        if (warehouse == null)
            return;
        if (await IsEntityReferenced(db, typeof(Location), warehouse.Id, ct))
        {
            Console.WriteLine($"Preserved {SampleWarehouseCode}: a branch or another module still references it.");
            return;
        }
        db.Locations.Remove(warehouse);
        await db.SaveChangesAsync(ct);
    }

    private static async Task RemoveUnusedCatalogAsync(ApplicationDbContext db, CancellationToken ct)
    {
        var unitId = Id("unit");
        foreach (var product in Products)
        {
            var productId = Id("product:" + product.Key);
            var skuId = Id("sku:" + product.Key);
            if (await IsCatalogReferenced(db, skuId, productId, ct))
            {
                Console.WriteLine(
                    $"Preserved fixture catalog for {product.Sku}: a stock, entry, or modeled foreign-key reference remains."
                );
                continue;
            }
            var sku = await db.ProductSkus.SingleOrDefaultAsync(x => x.Id == skuId && x.Sku == product.Sku, ct);
            var item = await db.Products.SingleOrDefaultAsync(x => x.Id == productId && x.Name == product.Name, ct);
            if (sku != null && item != null)
            {
                var variant = await db.ProductVariants.SingleOrDefaultAsync(
                    x => x.Id == Id("variant:" + product.Key) && x.ProductId == productId,
                    ct
                );
                db.ProductSkus.Remove(sku);
                if (variant != null)
                    db.ProductVariants.Remove(variant);
                db.Products.Remove(item);
            }
        }
        await db.SaveChangesAsync(ct);
        foreach (var name in Products.Select(x => x.Category).Distinct())
        {
            var categoryId = Id("category:" + name);
            var category = await db.Categories.SingleOrDefaultAsync(
                x => x.Id == categoryId && x.Code == "SAMPLE-" + name.ToUpperInvariant(),
                ct
            );
            if (category != null && !await db.Products.AnyAsync(x => x.CategoryId == categoryId, ct))
                db.Categories.Remove(category);
        }
        var unit = await db.Units.SingleOrDefaultAsync(x => x.Id == unitId && x.Code == "SAMPLE-UNIT", ct);
        if (unit != null && !await db.Products.AnyAsync(x => x.BaseUnitId == unitId, ct))
            db.Units.Remove(unit);
        await db.SaveChangesAsync(ct);
    }

    public static string ValidateBranchCode(string requested)
    {
        var code = requested.Trim().ToUpperInvariant();
        if (code is not (ManagerBranchCode or StaffBranchCode))
            throw new InvalidOperationException("Only BR-TEST-01 and BR-TEST-02 are approved for branch sample data.");
        return code;
    }

    private static Task<string?> RoleMember(
        ApplicationDbContext db,
        Guid branchId,
        string role,
        CancellationToken ct
    ) =>
        db
            .BranchMembers.Where(x =>
                x.LocationId == branchId
                && x.User.IsActive
                && db.UserRoles.Any(r => r.UserId == x.UserId && db.Roles.Any(y => y.Id == r.RoleId && y.Name == role))
            )
            .Select(x => x.UserId)
            .FirstOrDefaultAsync(ct);

    private static Task<string?> AnyBranchMember(ApplicationDbContext db, Guid branchId, CancellationToken ct) =>
        db
            .BranchMembers.Where(x =>
                x.LocationId == branchId
                && x.User.IsActive
                && db.UserRoles.Any(r =>
                    r.UserId == x.UserId
                    && db.Roles.Any(y =>
                        y.Id == r.RoleId && (y.Name == SystemRoles.BranchManager || y.Name == SystemRoles.BranchStaff)
                    )
                )
            )
            .Select(x => x.UserId)
            .FirstOrDefaultAsync(ct);

    private static void AddEntry(
        ApplicationDbContext db,
        Guid branchId,
        string code,
        string key,
        string actorId,
        string kind,
        string status,
        string note,
        string? skuKey,
        int quantity,
        DateTime createdUtc,
        string? reviewedById = null,
        DateTime? reviewedUtc = null,
        string? recipientId = null,
        Guid? destinationId = null,
        Guid? requestGroupId = null
    )
    {
        var id = Id($"entry:{code}:{key}");
        if (db.BranchEntries.Local.Any(x => x.Id == id) || db.BranchEntries.Any(x => x.Id == id))
            return;
        db.BranchEntries.Add(
            new BranchEntry
            {
                Id = id,
                LocationId = branchId,
                ActorId = actorId,
                RecipientId = recipientId,
                ProductSkuId = skuKey == null ? null : Id("sku:" + skuKey),
                Kind = kind,
                Status = status,
                Note = SampleNote + note,
                Quantity = quantity,
                CreatedUtc = createdUtc,
                ReviewedById = reviewedById,
                ReviewedUtc = reviewedUtc,
                DestinationId = destinationId,
                RequestGroupId = requestGroupId,
            }
        );
    }

    private static Guid[] EntryIds(string code) =>
        new[]
        {
            "request-pending",
            "request-approved",
            "request-rejected",
            "damage",
            "expiry",
            "near-expiry",
            "count-1",
            "count-2",
            "count-3",
            "count-4",
            "report-inventory",
            "report-low-stock",
            "task-pending",
            "task-completed",
            "message-manager",
            "message-staff",
            "warehouse-request",
            "notification-manager",
            "notification-staff",
        }
            .Select(key => Id($"entry:{code}:{key}"))
            .ToArray();

    private static bool IsUnmodifiedSeedEntry(BranchEntry entry, string code)
    {
        var expected = new Dictionary<string, (string Kind, string Status, string Note, string? Product, int Quantity)>
        {
            ["request-pending"] = ("Request", "Pending", "Restock priority shelf", "oil", 6),
            ["request-approved"] = ("Request", "Approved", "Weekly replenishment", "coffee", 12),
            ["request-rejected"] = ("Request", "Rejected", "Duplicate request", "tea", 4),
            ["damage"] = ("Damage", "Pending", "Sample: damaged packaging on shelf", "cleaner", 1),
            ["expiry"] = ("Expiry", "Pending", "Sample: expired batch found during count", "tea", 2),
            ["near-expiry"] = ("Near expiry", "Pending", "Sample: batch expires within 30 days", "coffee", 3),
            ["count-1"] = ("Count", "Recorded", "Sample opening count", "coffee", 24),
            ["count-2"] = ("Count", "Recorded", "Sample stock adjustment", "oil", -2),
            ["count-3"] = ("Count", "Recorded", "Sample goods received", "rice", 12),
            ["count-4"] = ("Count", "Recorded", "Sample damaged stock removal", "cleaner", -1),
            ["report-inventory"] = ("Report export", "Requested", "Sample: Inventory - CSV", null, 0),
            ["report-low-stock"] = ("Report export", "Requested", "Sample: Low stock - CSV", null, 0),
            ["task-pending"] = ("Task", "Pending", "Sample: verify the front display count", null, 0),
            ["task-completed"] = ("Task", "Completed", "Sample: weekly shelf check completed", null, 0),
            ["message-manager"] = ("Message", "Sent", "Sample: please confirm today's count", null, 0),
            ["message-staff"] = ("Message", "Sent", "Sample: count is complete", null, 0),
            ["warehouse-request"] = ("Warehouse request", "Pending", "Sample warehouse replenishment", "rice", 20),
            ["notification-manager"] = (
                "Notification",
                "Unread",
                "Sample notification: a branch request needs manager review",
                null,
                0
            ),
            ["notification-staff"] = (
                "Notification",
                "Unread",
                "Sample notification: your request was reviewed",
                null,
                0
            ),
            ["notification-manager"] = (
                "Notification",
                "Unread",
                "Sample notification: a branch request needs manager review",
                null,
                0
            ),
            ["notification-staff"] = (
                "Notification",
                "Unread",
                "Sample notification: your request was reviewed",
                null,
                0
            ),
        };
        var match = expected.FirstOrDefault(x => entry.Id == Id($"entry:{code}:{x.Key}"));
        if (
            match.Key == null
            || entry.Kind != match.Value.Kind
            || entry.Status != match.Value.Status
            || entry.Note != SampleNote + match.Value.Note
            || entry.Quantity != match.Value.Quantity
            || entry.ProductSkuId != (match.Value.Product == null ? null : Id("sku:" + match.Value.Product))
        )
            return false;
        var reviewed = match.Value.Status is "Approved" or "Rejected" or "Completed";
        return reviewed
            ? entry.ReviewedById != null && entry.ReviewedUtc == entry.CreatedUtc.AddDays(1)
            : entry.ReviewedById == null && entry.ReviewedUtc == null;
    }

    private static async Task<(int Eligible, int Referenced)> CatalogResetCountsAsync(
        ApplicationDbContext db,
        CancellationToken ct
    )
    {
        var eligible = 0;
        var referenced = 0;
        foreach (var product in Products)
        {
            if (!await db.Products.AnyAsync(x => x.Id == Id("product:" + product.Key), ct))
                continue;
            if (await IsCatalogReferenced(db, Id("sku:" + product.Key), Id("product:" + product.Key), ct))
                referenced++;
            else
                eligible++;
        }
        return (eligible, referenced);
    }

    private static async Task<bool> IsCatalogReferenced(
        ApplicationDbContext db,
        Guid skuId,
        Guid productId,
        CancellationToken ct
    )
    {
        if (
            await db.BranchStocks.AnyAsync(x => x.ProductSkuId == skuId, ct)
            || await db.BranchEntries.AnyAsync(x => x.ProductSkuId == skuId, ct)
        )
            return true;
        return await IsEntityReferenced(db, typeof(ProductSku), skuId, ct)
            || await IsEntityReferenced(db, typeof(Product), productId, ct);
    }

    private static async Task<bool> IsEntityReferenced(
        ApplicationDbContext db,
        Type principalType,
        Guid id,
        CancellationToken ct
    )
    {
        foreach (
            var foreignKey in db
                .Model.GetEntityTypes()
                .SelectMany(x => x.GetForeignKeys())
                .Where(x => x.PrincipalEntityType.ClrType == principalType)
        )
        {
            var dependentType = foreignKey.DeclaringEntityType.ClrType;
            if (dependentType == typeof(BranchStock) || dependentType == typeof(BranchEntry))
                continue;
            if (
                principalType == typeof(Product)
                && dependentType is var internalType
                && (internalType == typeof(ProductSku) || internalType == typeof(ProductVariant))
            )
                continue;
            var property = foreignKey.Properties.SingleOrDefault();
            var principalKey = foreignKey.PrincipalKey.Properties.SingleOrDefault();
            if (property == null || principalKey?.Name != "Id")
                continue;
            if (await HasReferenceAsync(db, dependentType, property.Name, id, ct))
                return true;
        }
        return false;
    }

    private static Task<bool> HasReferenceAsync(
        DbContext db,
        Type entityType,
        string propertyName,
        Guid value,
        CancellationToken ct
    )
    {
        var setMethod = typeof(DbContext)
            .GetMethods()
            .Single(m =>
                m.Name == nameof(DbContext.Set) && m.IsGenericMethodDefinition && m.GetParameters().Length == 0
            )
            .MakeGenericMethod(entityType);
        var query = (IQueryable)setMethod.Invoke(db, null)!;
        var propertyType = db.Model.FindEntityType(entityType)?.FindProperty(propertyName)?.ClrType
            ?? throw new InvalidOperationException(
                $"Could not inspect reference property {entityType.Name}.{propertyName}."
            );
        var parameter = System.Linq.Expressions.Expression.Parameter(entityType, "item");
        var property = System.Linq.Expressions.Expression.Call(
            typeof(EF),
            nameof(EF.Property),
            [propertyType],
            parameter,
            System.Linq.Expressions.Expression.Constant(propertyName)
        );
        System.Linq.Expressions.Expression comparisonValue =
            propertyType == typeof(Guid?)
                ? System.Linq.Expressions.Expression.Convert(
                    System.Linq.Expressions.Expression.Constant(value),
                    propertyType
                )
                : System.Linq.Expressions.Expression.Constant(value, propertyType);
        var predicate = System.Linq.Expressions.Expression.Lambda(
            System.Linq.Expressions.Expression.Equal(property, comparisonValue),
            parameter
        );
        var any = typeof(Queryable)
            .GetMethods()
            .Single(m => m.Name == nameof(Queryable.Any) && m.GetParameters().Length == 2)
            .MakeGenericMethod(entityType);
        return Task.FromResult(
            query.Provider.Execute<bool>(
                System.Linq.Expressions.Expression.Call(
                    any,
                    query.Expression,
                    System.Linq.Expressions.Expression.Quote(predicate)
                )
            )
        );
    }

    private static void PrintPreview(ResetPreview preview)
    {
        Console.WriteLine($"Reset preview for {preview.BranchCode} (read-only):");
        Console.WriteLine(
            $"  Entries eligible: {preview.EligibleEntries}; preserved/modified: {preview.PreservedEntries}"
        );
        Console.WriteLine(
            $"  Stock rows eligible: {preview.EligibleStocks}; changed/preserved: {preview.PreservedStocks}"
        );
        Console.WriteLine(
            $"  Catalog products eligible: {preview.CatalogProductsEligible}; referenced/preserved: {preview.CatalogProductsReferenced}"
        );
    }

    private static Guid StockVersion(string code, Guid skuId) => Id($"stock-version:{code}:{skuId:N}");

    private static Guid Id(string value) =>
        new(SHA256.HashData(Encoding.UTF8.GetBytes("aurevix-branch-sample:" + value))[..16]);
}
