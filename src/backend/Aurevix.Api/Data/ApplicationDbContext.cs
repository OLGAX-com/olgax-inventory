using Aurevix.Api.Modules.Branch;
using Aurevix.Api.Auth;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using Aurevix.Api.Modules.Admin.MasterData;
using Aurevix.Api.Modules.Admin.Access;
using Aurevix.Api.Modules.Purchasing.Orders;
using Aurevix.Api.Modules.Purchasing.Preferences;
using Aurevix.Api.Modules.Purchasing.Quotations;

namespace Aurevix.Api.Data;

public class ApplicationDbContext
    : IdentityDbContext<ApplicationUser>
{
    public DbSet<AuthenticationSession> AuthenticationSessions => Set<AuthenticationSession>();
    public DbSet<AuditEvent> AuditEvents => Set<AuditEvent>();
    public DbSet<VerificationChallenge> VerificationChallenges => Set<VerificationChallenge>();
    public DbSet<PasswordResetTicket> PasswordResetTickets => Set<PasswordResetTicket>();
    public DbSet<BranchMember> BranchMembers => Set<BranchMember>();
    public DbSet<BranchStock> BranchStocks => Set<BranchStock>();
    public DbSet<BranchEntry> BranchEntries => Set<BranchEntry>();
    public DbSet<Location> Locations => Set<Location>();
    public DbSet<LocationCodeCounter> LocationCodeCounters => Set<LocationCodeCounter>();
    public DbSet<UserLocationAssignment> UserLocationAssignments => Set<UserLocationAssignment>();
    public DbSet<RolePermissionSetting> RolePermissionSettings => Set<RolePermissionSetting>();
    public DbSet<Category> Categories => Set<Category>();
    public DbSet<Brand> Brands => Set<Brand>();
    public DbSet<Unit> Units => Set<Unit>();
    public DbSet<Product> Products => Set<Product>();
    public DbSet<ProductVariant> ProductVariants => Set<ProductVariant>();
    public DbSet<ProductSku> ProductSkus => Set<ProductSku>();
    public DbSet<PurchaseOrder> PurchaseOrders => Set<PurchaseOrder>();
    public DbSet<PurchaseOrderLine> PurchaseOrderLines => Set<PurchaseOrderLine>();
    public DbSet<PurchaseOrderRevision> PurchaseOrderRevisions => Set<PurchaseOrderRevision>();
    public DbSet<PurchaseOrderRevisionLine> PurchaseOrderRevisionLines => Set<PurchaseOrderRevisionLine>();
    public DbSet<PurchasingQuotation> PurchasingQuotations => Set<PurchasingQuotation>();
    public DbSet<PurchasingQuotationLine> PurchasingQuotationLines => Set<PurchasingQuotationLine>();
    public DbSet<PurchasingQuotationHistory> PurchasingQuotationHistory => Set<PurchasingQuotationHistory>();
    public DbSet<PurchasingQuotationHistoryLine> PurchasingQuotationHistoryLines => Set<PurchasingQuotationHistoryLine>();
    public DbSet<PurchasingUserPreference> PurchasingUserPreferences => Set<PurchasingUserPreference>();

    public ApplicationDbContext(
        DbContextOptions<ApplicationDbContext> options)
        : base(options)
    {
    }

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);
        BranchModel.Configure(builder);
        builder.Entity<UserLocationAssignment>(entity =>
        {
            entity.HasKey(item => item.UserId);
            entity.Property(item => item.UserId).HasMaxLength(450);
            entity.HasIndex(item => item.LocationId);
            entity.HasOne<ApplicationUser>().WithMany().HasForeignKey(item => item.UserId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasOne<Location>().WithMany().HasForeignKey(item => item.LocationId)
                .OnDelete(DeleteBehavior.Restrict);
        });
        builder.Entity<RolePermissionSetting>(entity =>
        {
            entity.HasKey(item => new { item.RoleId, item.PermissionKey });
            entity.Property(item => item.RoleId).HasMaxLength(450);
            entity.Property(item => item.PermissionKey).HasMaxLength(40);
            entity.Property(item => item.Level).HasMaxLength(24);
            entity.Property(item => item.Revision).IsConcurrencyToken();
            entity.HasOne<IdentityRole>().WithMany().HasForeignKey(item => item.RoleId)
                .OnDelete(DeleteBehavior.Cascade);
        });
        builder.Entity<ApplicationUser>().Property(user => user.AccountSetup).HasDefaultValue(AccountSetupState.Complete);
        builder.Entity<ApplicationUser>().Property(user => user.IsActive).HasDefaultValue(true);
        builder.Entity<ApplicationUser>().HasIndex(user => user.NormalizedEmail)
            .HasDatabaseName("IX_AspNetUsers_NormalizedEmail_Unique").IsUnique()
            .HasFilter("\"NormalizedEmail\" IS NOT NULL AND \"NormalizedEmail\" <> ''");
        builder.Entity<AuditEvent>(entity =>
        {
            entity.Property(item => item.Code).HasMaxLength(40);
            entity.Property(item => item.Category).HasMaxLength(24);
            entity.Property(item => item.Outcome).HasMaxLength(16);
            entity.Property(item => item.ActorUserId).HasMaxLength(128);
            entity.Property(item => item.ActorDisplay).HasMaxLength(80);
            entity.Property(item => item.ActorRoles).HasMaxLength(128);
            entity.Property(item => item.TargetType).HasMaxLength(32);
            entity.Property(item => item.TargetId).HasMaxLength(128);
            entity.Property(item => item.CorrelationId).HasMaxLength(32);
            entity.Property(item => item.ChangedFields).HasMaxLength(256);
            entity.HasIndex(item => new { item.OccurredAtUtc, item.Id });
            entity.HasIndex(item => new { item.Category, item.OccurredAtUtc, item.Id });
        });
        builder.Entity<AuthenticationSession>(entity =>
        {
            entity.HasKey(session => session.Id);
            entity.Property(session => session.Id).HasMaxLength(64);
            entity.Property(session => session.SecurityStampHash).HasMaxLength(64).IsRequired();
            entity.Property(session => session.RolesHash).HasMaxLength(64).IsRequired();
            entity.HasIndex(session => new { session.UserId, session.RevokedAtUtc });
            entity.HasIndex(session => session.ExpiresAtUtc);
            entity.HasOne(session => session.User).WithMany().HasForeignKey(session => session.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });
        builder.Entity<VerificationChallenge>(entity =>
        {
            entity.HasKey(challenge => challenge.Id);
            entity.Property(challenge => challenge.CodeDigest).HasMaxLength(64).IsRequired();
            entity.Property(challenge => challenge.NormalizedEmail).HasMaxLength(256).IsRequired();
            entity.Property(challenge => challenge.DeliveryStatus).HasMaxLength(16).IsRequired();
            entity.HasIndex(challenge => new { challenge.UserId, challenge.Purpose, challenge.CreatedAtUtc });
            entity.HasIndex(challenge => challenge.ExpiresAtUtc);
            entity.HasOne(challenge => challenge.User).WithMany().HasForeignKey(challenge => challenge.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });
        builder.Entity<PasswordResetTicket>(entity =>
        {
            entity.HasKey(ticket => ticket.Id);
            entity.Property(ticket => ticket.TicketDigest).HasMaxLength(64).IsRequired();
            entity.Property(ticket => ticket.NormalizedEmail).HasMaxLength(256).IsRequired();
            entity.HasIndex(ticket => ticket.TicketDigest).IsUnique();
            entity.HasIndex(ticket => ticket.ExpiresAtUtc);
            entity.HasOne(ticket => ticket.User).WithMany().HasForeignKey(ticket => ticket.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });
        ConfigurePurchasing(builder);
        ConfigurePurchasingQuotations(builder);
        ConfigurePurchasingPreferences(builder);
        ConfigureMasterData(builder);
    }

    private static void ConfigurePurchasingPreferences(ModelBuilder builder)
    {
        builder.Entity<PurchasingUserPreference>(entity =>
        {
            entity.HasKey(item => item.Id);
            entity.Property(item => item.UserId).HasMaxLength(450).IsRequired();
            entity.Property(item => item.DefaultScreen).HasMaxLength(3).IsRequired();
            entity.Property(item => item.DisplayDensity).HasMaxLength(16).IsRequired();
            entity.Property(item => item.DefaultSearchText).HasMaxLength(128).IsRequired();
            entity.Property(item => item.Revision).IsConcurrencyToken();
            entity.HasIndex(item => item.UserId).IsUnique();
            entity.HasOne<ApplicationUser>().WithMany().HasForeignKey(item => item.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });
    }

    private static void ConfigurePurchasingQuotations(ModelBuilder builder)
    {
        builder.Entity<PurchasingQuotation>(entity =>
        {
            entity.HasKey(item => item.Id);
            entity.Property(item => item.Reference).HasMaxLength(24).IsRequired();
            entity.HasIndex(item => item.Reference).IsUnique();
            entity.Property(item => item.SupplierExternalId).HasMaxLength(128).IsRequired();
            entity.Property(item => item.SupplierNameSnapshot).HasMaxLength(160).IsRequired();
            entity.Property(item => item.ExternalQuotationReference).HasMaxLength(128);
            entity.Property(item => item.CurrencyCode).HasMaxLength(3).IsRequired();
            entity.Property(item => item.Notes).HasMaxLength(2000);
            entity.Property(item => item.CreatedByUserId).HasMaxLength(450).IsRequired();
            entity.Property(item => item.CreatedAtUtc).IsRequired();
            entity.Property(item => item.UpdatedAtUtc).IsRequired();
            entity.Property(item => item.Revision).IsConcurrencyToken();
            entity.HasIndex(item => new { item.CreatedByUserId, item.UpdatedAtUtc });
            entity.HasIndex(item => item.SupplierExternalId);
            entity.HasOne<ApplicationUser>().WithMany().HasForeignKey(item => item.CreatedByUserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        builder.Entity<PurchasingQuotationLine>(entity =>
        {
            entity.HasKey(line => line.Id);
            entity.Property(line => line.ProductExternalId).HasMaxLength(128).IsRequired();
            entity.Property(line => line.ProductCodeSnapshot).HasMaxLength(64).IsRequired();
            entity.Property(line => line.ProductNameSnapshot).HasMaxLength(160).IsRequired();
            entity.Property(line => line.UnitSnapshot).HasMaxLength(64).IsRequired();
            entity.Property(line => line.QuotedQuantity).HasPrecision(18, 3);
            entity.Property(line => line.UnitPrice).HasPrecision(18, 4);
            entity.Property(line => line.AvailableQuantity).HasPrecision(18, 3);
            entity.ToTable(table =>
            {
                table.HasCheckConstraint("CK_PurchasingQuotationLines_QuotedQuantity_Positive", "\"QuotedQuantity\" > 0");
                table.HasCheckConstraint("CK_PurchasingQuotationLines_UnitPrice_NonNegative", "\"UnitPrice\" >= 0");
                table.HasCheckConstraint("CK_PurchasingQuotationLines_AvailableQuantity_NonNegative", "\"AvailableQuantity\" IS NULL OR \"AvailableQuantity\" >= 0");
            });
            entity.HasIndex(line => new { line.PurchasingQuotationId, line.LineNumber }).IsUnique();
            entity.HasIndex(line => new { line.ProductExternalId, line.UnitSnapshot });
            entity.HasOne(line => line.Quotation).WithMany(item => item.Lines)
                .HasForeignKey(line => line.PurchasingQuotationId).OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<PurchasingQuotationHistory>(entity =>
        {
            entity.HasKey(item => item.Id);
            entity.Property(item => item.SupplierExternalId).HasMaxLength(128).IsRequired();
            entity.Property(item => item.SupplierNameSnapshot).HasMaxLength(160).IsRequired();
            entity.Property(item => item.ExternalQuotationReference).HasMaxLength(128);
            entity.Property(item => item.CurrencyCode).HasMaxLength(3).IsRequired();
            entity.Property(item => item.Notes).HasMaxLength(2000);
            entity.Property(item => item.ChangedByUserId).HasMaxLength(450).IsRequired();
            entity.Property(item => item.ChangedByUsernameSnapshot).HasMaxLength(256).IsRequired();
            entity.HasIndex(item => new { item.PurchasingQuotationId, item.Revision }).IsUnique();
            entity.HasOne(item => item.Quotation).WithMany().HasForeignKey(item => item.PurchasingQuotationId)
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<ApplicationUser>().WithMany().HasForeignKey(item => item.ChangedByUserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        builder.Entity<PurchasingQuotationHistoryLine>(entity =>
        {
            entity.HasKey(line => line.Id);
            entity.Property(line => line.ProductExternalId).HasMaxLength(128).IsRequired();
            entity.Property(line => line.ProductCodeSnapshot).HasMaxLength(64).IsRequired();
            entity.Property(line => line.ProductNameSnapshot).HasMaxLength(160).IsRequired();
            entity.Property(line => line.UnitSnapshot).HasMaxLength(64).IsRequired();
            entity.Property(line => line.QuotedQuantity).HasPrecision(18, 3);
            entity.Property(line => line.UnitPrice).HasPrecision(18, 4);
            entity.Property(line => line.AvailableQuantity).HasPrecision(18, 3);
            entity.ToTable(table =>
            {
                table.HasCheckConstraint("CK_PurchasingQuotationHistoryLines_QuotedQuantity_Positive", "\"QuotedQuantity\" > 0");
                table.HasCheckConstraint("CK_PurchasingQuotationHistoryLines_UnitPrice_NonNegative", "\"UnitPrice\" >= 0");
                table.HasCheckConstraint("CK_PurchasingQuotationHistoryLines_AvailableQuantity_NonNegative", "\"AvailableQuantity\" IS NULL OR \"AvailableQuantity\" >= 0");
            });
            entity.HasIndex(line => new { line.PurchasingQuotationHistoryId, line.LineNumber }).IsUnique();
            entity.HasOne(line => line.History).WithMany(item => item.Lines)
                .HasForeignKey(line => line.PurchasingQuotationHistoryId).OnDelete(DeleteBehavior.Cascade);
        });
    }

    private static void ConfigurePurchasing(ModelBuilder builder)
    {
        builder.Entity<PurchaseOrder>(entity =>
        {
            entity.HasKey(order => order.Id);
            entity.Property(order => order.Reference).HasMaxLength(32).IsRequired();
            entity.Property(order => order.Status).HasMaxLength(16).IsRequired();
            entity.Property(order => order.SupplierId).HasMaxLength(128).IsRequired();
            entity.Property(order => order.SupplierNameSnapshot).HasMaxLength(160).IsRequired();
            entity.Property(order => order.WarehouseId).HasMaxLength(128).IsRequired();
            entity.Property(order => order.WarehouseNameSnapshot).HasMaxLength(160).IsRequired();
            entity.Property(order => order.Notes).HasMaxLength(2000);
            entity.Property(order => order.CreatedByUserId).HasMaxLength(450).IsRequired();
            entity.Property(order => order.CreatedAtUtc).IsRequired();
            entity.Property(order => order.UpdatedAtUtc).IsRequired();
            entity.Property(order => order.Revision).IsConcurrencyToken();
            entity.ToTable(table => table.HasCheckConstraint("CK_PurchaseOrders_DraftOnly", "\"Status\" = 'Draft'"));
            entity.HasIndex(order => order.Reference).IsUnique();
            entity.HasIndex(order => new { order.CreatedByUserId, order.Status, order.UpdatedAtUtc });
            entity.HasIndex(order => order.SupplierId);
            entity.HasIndex(order => order.WarehouseId);
            entity.HasOne<ApplicationUser>().WithMany().HasForeignKey(order => order.CreatedByUserId)
                .OnDelete(DeleteBehavior.Restrict);
            // Supplier/Warehouse IDs remain external references until their owners approve shared FKs.
        });

        builder.Entity<PurchaseOrderLine>(entity =>
        {
            entity.HasKey(line => line.Id);
            entity.Property(line => line.ProductId).HasMaxLength(128).IsRequired();
            entity.Property(line => line.ProductCodeSnapshot).HasMaxLength(64).IsRequired();
            entity.Property(line => line.ProductNameSnapshot).HasMaxLength(160).IsRequired();
            entity.Property(line => line.UnitSnapshot).HasMaxLength(64).IsRequired();
            entity.Property(line => line.Quantity).IsRequired();
            entity.ToTable(table => table.HasCheckConstraint("CK_PurchaseOrderLines_Quantity_Positive", "\"Quantity\" > 0"));
            entity.HasIndex(line => line.PurchaseOrderId);
            entity.HasIndex(line => line.ProductId);
            entity.HasOne(line => line.PurchaseOrder).WithMany(order => order.Lines)
                .HasForeignKey(line => line.PurchaseOrderId).OnDelete(DeleteBehavior.Cascade);
            // Product ID is intentionally not a local FK; product master data has another owner.
        });

        builder.Entity<PurchaseOrderRevision>(entity =>
        {
            entity.HasKey(revision => revision.Id);
            entity.Property(revision => revision.Reference).HasMaxLength(32).IsRequired();
            entity.Property(revision => revision.Status).HasMaxLength(16).IsRequired();
            entity.Property(revision => revision.SupplierId).HasMaxLength(128).IsRequired();
            entity.Property(revision => revision.SupplierNameSnapshot).HasMaxLength(160).IsRequired();
            entity.Property(revision => revision.WarehouseId).HasMaxLength(128).IsRequired();
            entity.Property(revision => revision.WarehouseNameSnapshot).HasMaxLength(160).IsRequired();
            entity.Property(revision => revision.Notes).HasMaxLength(2000);
            entity.Property(revision => revision.CreatedByUserId).HasMaxLength(450).IsRequired();
            entity.Property(revision => revision.ChangedByUserId).HasMaxLength(450).IsRequired();
            entity.Property(revision => revision.ChangedByUsernameSnapshot).HasMaxLength(256).IsRequired();
            entity.ToTable(table => table.HasCheckConstraint("CK_PurchaseOrderRevisions_DraftOnly", "\"Status\" = 'Draft'"));
            entity.HasIndex(revision => new { revision.PurchaseOrderId, revision.Revision }).IsUnique();
            entity.HasIndex(revision => new { revision.PurchaseOrderId, revision.ChangedAtUtc });
            entity.HasOne(revision => revision.PurchaseOrder).WithMany(order => order.Revisions)
                .HasForeignKey(revision => revision.PurchaseOrderId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<ApplicationUser>().WithMany().HasForeignKey(revision => revision.ChangedByUserId)
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<ApplicationUser>().WithMany().HasForeignKey(revision => revision.CreatedByUserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        builder.Entity<PurchaseOrderRevisionLine>(entity =>
        {
            entity.HasKey(line => line.Id);
            entity.Property(line => line.ProductId).HasMaxLength(128).IsRequired();
            entity.Property(line => line.ProductCodeSnapshot).HasMaxLength(64).IsRequired();
            entity.Property(line => line.ProductNameSnapshot).HasMaxLength(160).IsRequired();
            entity.Property(line => line.UnitSnapshot).HasMaxLength(64).IsRequired();
            entity.ToTable(table =>
            {
                table.HasCheckConstraint("CK_PurchaseOrderRevisionLines_LineNumber_Positive", "\"LineNumber\" > 0");
                table.HasCheckConstraint("CK_PurchaseOrderRevisionLines_Quantity_Positive", "\"Quantity\" > 0");
            });
            entity.HasIndex(line => new { line.PurchaseOrderRevisionId, line.LineNumber }).IsUnique();
            entity.HasOne(line => line.RevisionSnapshot).WithMany(revision => revision.Lines)
                .HasForeignKey(line => line.PurchaseOrderRevisionId).OnDelete(DeleteBehavior.Cascade);
        });
    }

    private static void ConfigureMasterData(ModelBuilder builder)
    {
        builder.Entity<Location>(entity =>
        {
            entity.HasKey(item => item.Id);
            entity.Property(item => item.Code).HasMaxLength(32).IsRequired();
            entity.Property(item => item.NormalizedCode).HasMaxLength(32).IsRequired();
            entity.Property(item => item.Name).HasMaxLength(120).IsRequired();
            entity.Property(item => item.NormalizedName).HasMaxLength(120).IsRequired();
            entity.Property(item => item.Type).HasMaxLength(16).IsRequired();
            entity.Property(item => item.Status).HasMaxLength(16).IsRequired();
            entity.Property(item => item.Address).HasMaxLength(300).IsRequired();
            entity.Property(item => item.Description).HasMaxLength(500).IsRequired();
            entity.Property(item => item.Version).IsConcurrencyToken();
            entity.HasIndex(item => item.NormalizedCode).IsUnique();
            entity.HasIndex(item => item.NormalizedName).IsUnique();
            entity.HasOne(item => item.Parent).WithMany(item => item.Children).HasForeignKey(item => item.ParentLocationId).OnDelete(DeleteBehavior.Restrict);
        });
        builder.Entity<LocationCodeCounter>(entity =>
        {
            entity.HasKey(item => item.Type);
            entity.Property(item => item.Type).HasMaxLength(16);
            entity.Property(item => item.Version).IsConcurrencyToken();
            entity.HasData(
                new LocationCodeCounter { Type = "Branch", NextValue = 1, Version = 1 },
                new LocationCodeCounter { Type = "Warehouse", NextValue = 1, Version = 1 },
                new LocationCodeCounter { Type = "Storage", NextValue = 1, Version = 1 });
        });
        ConfigureReference<Category>(builder, "Categories");
        ConfigureReference<Brand>(builder, "Brands");
        builder.Entity<Unit>(entity =>
        {
            ConfigureReferenceProperties(entity);
            entity.Property(item => item.MeasurementType).HasMaxLength(16).IsRequired();
            entity.Property(item => item.Conversion).HasMaxLength(160).IsRequired();
        });
        builder.Entity<Product>(entity =>
        {
            entity.HasKey(item => item.Id);
            entity.Property(item => item.Name).HasMaxLength(160).IsRequired();
            entity.Property(item => item.Packaging).HasMaxLength(120).IsRequired();
            entity.Property(item => item.Status).HasMaxLength(16).IsRequired();
            entity.Property(item => item.Version).IsConcurrencyToken();
            entity.HasOne(item => item.Category).WithMany().HasForeignKey(item => item.CategoryId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(item => item.Brand).WithMany().HasForeignKey(item => item.BrandId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(item => item.BaseUnit).WithMany().HasForeignKey(item => item.BaseUnitId).OnDelete(DeleteBehavior.Restrict);
        });
        builder.Entity<ProductVariant>(entity =>
        {
            entity.HasKey(item => item.Id);
            entity.Property(item => item.Size).HasMaxLength(80).IsRequired();
            entity.Property(item => item.NormalizedSize).HasMaxLength(80).IsRequired();
            entity.Property(item => item.Barcode).HasMaxLength(80).IsRequired();
            entity.HasIndex(item => new { item.ProductId, item.NormalizedSize }).IsUnique();
            entity.HasAlternateKey(item => new { item.Id, item.ProductId });
            entity.HasOne<Product>().WithMany(item => item.Variants).HasForeignKey(item => item.ProductId).OnDelete(DeleteBehavior.Cascade);
        });
        builder.Entity<ProductSku>(entity =>
        {
            entity.HasKey(item => item.Id);
            entity.Property(item => item.Sku).HasMaxLength(64).IsRequired();
            entity.Property(item => item.NormalizedSku).HasMaxLength(64).IsRequired();
            entity.HasIndex(item => item.NormalizedSku).IsUnique();
            entity.HasIndex(item => item.ProductId).IsUnique().HasFilter("\"VariantId\" IS NULL");
            entity.HasIndex(item => item.VariantId).IsUnique().HasFilter("\"VariantId\" IS NOT NULL");
            entity.HasOne<Product>().WithMany().HasForeignKey(item => item.ProductId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne<ProductVariant>().WithMany().HasForeignKey(item => new { item.VariantId, item.ProductId })
                .HasPrincipalKey(item => new { item.Id, item.ProductId }).OnDelete(DeleteBehavior.Cascade);
        });
    }

    private static void ConfigureReference<TEntity>(ModelBuilder builder, string table)
        where TEntity : class
    {
        var entity = builder.Entity<TEntity>();
        ConfigureReferenceProperties(entity);
    }

    private static void ConfigureReferenceProperties<TEntity>(Microsoft.EntityFrameworkCore.Metadata.Builders.EntityTypeBuilder<TEntity> entity)
        where TEntity : class
    {
        entity.HasKey("Id");
        entity.Property<string>("Name").HasMaxLength(120).IsRequired();
        entity.Property<string>("NormalizedName").HasMaxLength(120).IsRequired();
        entity.Property<string>("Code").HasMaxLength(32).IsRequired();
        entity.Property<string>("NormalizedCode").HasMaxLength(32).IsRequired();
        entity.Property<string>("Description").HasMaxLength(500).IsRequired();
        entity.Property<string>("Status").HasMaxLength(16).IsRequired();
        entity.Property<int>("Version").IsConcurrencyToken();
        entity.HasIndex("NormalizedName").IsUnique();
        entity.HasIndex("NormalizedCode").IsUnique();
    }

    // Identity writes revoke affected sessions in the same SaveChanges transaction.
    // A remove/re-add or deactivate/reactivate cannot restore an old session.
    private HashSet<string> ChangedUsers()
    {
        ChangeTracker.DetectChanges();
        var ids = ChangeTracker.Entries<ApplicationUser>()
            .Where(entry => entry.State == EntityState.Modified && new[]
            {
                nameof(ApplicationUser.IsActive), nameof(ApplicationUser.SecurityStamp),
                nameof(ApplicationUser.PasswordHash), nameof(ApplicationUser.TwoFactorEnabled),
                nameof(ApplicationUser.UserName), nameof(ApplicationUser.LockoutEnd),
                nameof(ApplicationUser.Email), nameof(ApplicationUser.NormalizedEmail),
                nameof(ApplicationUser.EmailConfirmed), nameof(ApplicationUser.AccountSetup)
            }.Any(property => entry.Property(property).IsModified &&
                !Equals(entry.Property(property).OriginalValue, entry.Property(property).CurrentValue)))
            .Select(entry => entry.Entity.Id).ToHashSet();
        ids.UnionWith(ChangeTracker.Entries<IdentityUserRole<string>>()
            .Where(entry => entry.State is EntityState.Added or EntityState.Deleted)
            .Select(entry => entry.Entity.UserId));
        ids.UnionWith(ChangeTracker.Entries<UserLocationAssignment>()
            .Where(entry => entry.State is EntityState.Added or EntityState.Modified or EntityState.Deleted)
            .Select(entry => entry.Entity.UserId));
        ids.UnionWith(ChangeTracker.Entries<BranchMember>()
            .Where(entry => entry.State is EntityState.Added or EntityState.Deleted ||
                entry.State == EntityState.Modified && entry.Property(member => member.LocationId).IsModified &&
                entry.Property(member => member.LocationId).OriginalValue != entry.Entity.LocationId)
            .Select(entry => entry.Entity.UserId));
        return ids;
    }

    private string[] ChangedRoles() => ChangeTracker.Entries<IdentityRole>()
        .Where(entry => entry.State == EntityState.Deleted ||
            entry.State == EntityState.Modified && entry.Property(role => role.Name).IsModified &&
                entry.Property(role => role.Name).OriginalValue != entry.Entity.Name)
        .Select(entry => entry.Entity.Id).ToArray();

    private void EnsurePurchasingRevisionsAreAppendOnly()
    {
        ChangeTracker.DetectChanges();
        if (ChangeTracker.Entries<PurchaseOrderRevision>().Any(entry => entry.State is EntityState.Modified or EntityState.Deleted) ||
            ChangeTracker.Entries<PurchaseOrderRevisionLine>().Any(entry => entry.State is EntityState.Modified or EntityState.Deleted))
            throw new InvalidOperationException("Purchasing Draft revision snapshots are append-only.");
    }

    private void EnsurePurchasingQuotationHistoryIsAppendOnly()
    {
        ChangeTracker.DetectChanges();
        if (ChangeTracker.Entries<PurchasingQuotationHistory>().Any(entry => entry.State is EntityState.Modified or EntityState.Deleted) ||
            ChangeTracker.Entries<PurchasingQuotationHistoryLine>().Any(entry => entry.State is EntityState.Modified or EntityState.Deleted))
            throw new InvalidOperationException("Purchasing quotation history snapshots are append-only.");
    }

    public override async Task<int> SaveChangesAsync(bool acceptAllChangesOnSuccess, CancellationToken cancellationToken = default)
    {
        EnsurePurchasingRevisionsAreAppendOnly();
        EnsurePurchasingQuotationHistoryIsAppendOnly();
        var users = ChangedUsers();
        var roles = ChangedRoles();
        if (roles.Length > 0)
            users.UnionWith(await UserRoles.Where(link => roles.Contains(link.RoleId))
                .Select(link => link.UserId).ToListAsync(cancellationToken));
        if (users.Count > 0)
            foreach (var session in await AuthenticationSessions.Where(session => users.Contains(session.UserId) &&
                session.RevokedAtUtc == null).ToListAsync(cancellationToken))
                session.RevokedAtUtc = DateTimeOffset.UtcNow;
        return await base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken);
    }

    public override int SaveChanges(bool acceptAllChangesOnSuccess)
    {
        EnsurePurchasingRevisionsAreAppendOnly();
        EnsurePurchasingQuotationHistoryIsAppendOnly();
        var users = ChangedUsers();
        var roles = ChangedRoles();
        if (roles.Length > 0)
            users.UnionWith(UserRoles.Where(link => roles.Contains(link.RoleId)).Select(link => link.UserId).ToList());
        if (users.Count > 0)
            foreach (var session in AuthenticationSessions.Where(session => users.Contains(session.UserId) &&
                session.RevokedAtUtc == null).ToList())
                session.RevokedAtUtc = DateTimeOffset.UtcNow;
        return base.SaveChanges(acceptAllChangesOnSuccess);
    }
}
