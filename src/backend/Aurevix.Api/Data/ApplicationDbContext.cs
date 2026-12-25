using Aurevix.Api.Modules.Supplier;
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
using Aurevix.Api.Modules.Warehouse.Domain;
using Aurevix.Api.Shared.Chat.Models;
using Aurevix.Api.Shared.Email;

namespace Aurevix.Api.Data;

public class ApplicationDbContext
    : IdentityDbContext<ApplicationUser>
{
    public DbSet<SupplierProfile> SupplierProfiles => Set<SupplierProfile>();
    public DbSet<SupplierOrder> SupplierOrders => Set<SupplierOrder>();
    public DbSet<SupplierOrderPrice> SupplierOrderPrices => Set<SupplierOrderPrice>();
    public DbSet<SupplierEvent> SupplierEvents => Set<SupplierEvent>();
    public DbSet<SupplierProposal> SupplierProposals => Set<SupplierProposal>();
    public DbSet<SupplierReturn> SupplierReturns => Set<SupplierReturn>();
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
    public DbSet<EmailOutboxMessage> EmailOutboxMessages => Set<EmailOutboxMessage>();
    public DbSet<WarehouseZone> WarehouseZones => Set<WarehouseZone>();
    public DbSet<WarehouseShelfLocation> WarehouseShelfLocations => Set<WarehouseShelfLocation>();
    public DbSet<WarehouseStockItem> WarehouseStockItems => Set<WarehouseStockItem>();
    public DbSet<WarehouseAuditLog> WarehouseAuditLogs => Set<WarehouseAuditLog>();
    public DbSet<WarehouseBranchRequest> WarehouseBranchRequests => Set<WarehouseBranchRequest>();
    public DbSet<WarehouseBranchRequestItem> WarehouseBranchRequestItems => Set<WarehouseBranchRequestItem>();
    public DbSet<WarehousePickingTask> WarehousePickingTasks => Set<WarehousePickingTask>();
    public DbSet<WarehouseRelocationTask> WarehouseRelocationTasks => Set<WarehouseRelocationTask>();
    public DbSet<WarehouseStaffTask> WarehouseStaffTasks => Set<WarehouseStaffTask>();
    public DbSet<WarehouseStockAdjustment> WarehouseStockAdjustments => Set<WarehouseStockAdjustment>();
    public DbSet<WarehouseExceptionRecord> WarehouseExceptionRecords => Set<WarehouseExceptionRecord>();
    public DbSet<WarehouseManagerInstruction> WarehouseManagerInstructions => Set<WarehouseManagerInstruction>();
    public DbSet<WarehouseSopScorecard> WarehouseSopScorecards => Set<WarehouseSopScorecard>();
    public DbSet<WarehouseSopFinding> WarehouseSopFindings => Set<WarehouseSopFinding>();
    public DbSet<WarehouseStaffMemberRecord> WarehouseStaffMembers => Set<WarehouseStaffMemberRecord>();
    public DbSet<WarehouseNotificationRecord> WarehouseNotifications => Set<WarehouseNotificationRecord>();
    public DbSet<WarehouseChatConversation> WarehouseChatConversations => Set<WarehouseChatConversation>();
    public DbSet<WarehouseChatMessage> WarehouseChatMessages => Set<WarehouseChatMessage>();
    public DbSet<WarehouseUserProfile> WarehouseUserProfiles => Set<WarehouseUserProfile>();
    public DbSet<WarehouseReplenishmentRequest> WarehouseReplenishmentRequests => Set<WarehouseReplenishmentRequest>();
    public DbSet<WarehouseGoodsReceipt> WarehouseGoodsReceipts => Set<WarehouseGoodsReceipt>();
    public DbSet<WarehouseGoodsReceiptLine> WarehouseGoodsReceiptLines => Set<WarehouseGoodsReceiptLine>();
    public DbSet<WarehouseKpiRevisionRequest> WarehouseKpiRevisionRequests => Set<WarehouseKpiRevisionRequest>();
    public DbSet<WarehouseSupplyAdjustmentRequest> WarehouseSupplyAdjustmentRequests => Set<WarehouseSupplyAdjustmentRequest>();
    public DbSet<WarehouseSopChecklistItem> WarehouseSopChecklistItems => Set<WarehouseSopChecklistItem>();
    public DbSet<WarehouseRegularPurchaseSchedule> WarehouseRegularPurchaseSchedules => Set<WarehouseRegularPurchaseSchedule>();
    public DbSet<WarehouseProductExpiryRule> WarehouseProductExpiryRules => Set<WarehouseProductExpiryRule>();
    public DbSet<WarehouseExceptionDisposition> WarehouseExceptionDispositions => Set<WarehouseExceptionDisposition>();
    public DbSet<WarehouseExceptionDisposal> WarehouseExceptionDisposals => Set<WarehouseExceptionDisposal>();
    public DbSet<WarehouseStockEntryRecord> WarehouseStockEntries => Set<WarehouseStockEntryRecord>();
    public DbSet<WarehouseAdjustmentHistoryRecord> WarehouseAdjustmentHistories => Set<WarehouseAdjustmentHistoryRecord>();
    public DbSet<WarehouseExceptionDecisionHistoryRecord> WarehouseExceptionDecisionHistories => Set<WarehouseExceptionDecisionHistoryRecord>();
    public DbSet<WarehouseAuditCodeRecord> WarehouseAuditCodes => Set<WarehouseAuditCodeRecord>();
    public DbSet<ChatConversation> ChatConversations => Set<ChatConversation>();
    public DbSet<ChatParticipant> ChatParticipants => Set<ChatParticipant>();
    public DbSet<ChatMessage> ChatMessages => Set<ChatMessage>();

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
        SupplierModel.Configure(builder);
        ConfigurePurchasingPreferences(builder);
        ConfigureEmailOutbox(builder);
        ConfigureMasterData(builder);
        ConfigureWarehouse(builder);
        ConfigureWarehouseWorkflows(builder);
        ConfigureChat(builder);
    }

    private static void ConfigureChat(ModelBuilder builder)
    {
        builder.Entity<ChatConversation>(entity =>
        {
            entity.HasKey(item => item.Id);
            entity.Property(item => item.Type).HasMaxLength(16).IsRequired();
            entity.Property(item => item.DirectConversationKey).HasMaxLength(64).IsRequired();
            entity.Property(item => item.LastMessageSequence).IsConcurrencyToken();
            entity.HasIndex(item => item.DirectConversationKey).IsUnique();
        });
        builder.Entity<ChatParticipant>(entity =>
        {
            entity.HasKey(item => new { item.ConversationId, item.UserId });
            entity.Property(item => item.UserId).HasMaxLength(450).IsRequired();
            entity.HasIndex(item => new { item.UserId, item.ConversationId });
            entity.HasOne(item => item.Conversation).WithMany(conversation => conversation.Participants)
                .HasForeignKey(item => item.ConversationId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(item => item.User).WithMany().HasForeignKey(item => item.UserId)
                .OnDelete(DeleteBehavior.Restrict);
        });
        builder.Entity<ChatMessage>(entity =>
        {
            entity.HasKey(item => item.Id);
            entity.Property(item => item.SenderUserId).HasMaxLength(450).IsRequired();
            entity.Property(item => item.Body).HasMaxLength(2000).IsRequired();
            entity.HasIndex(item => new { item.ConversationId, item.Sequence }).IsUnique();
            entity.HasIndex(item => new { item.ConversationId, item.SenderUserId, item.ClientMessageId }).IsUnique();
            entity.HasOne(item => item.Conversation).WithMany(conversation => conversation.Messages)
                .HasForeignKey(item => item.ConversationId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(item => item.Sender).WithMany().HasForeignKey(item => item.SenderUserId)
                .OnDelete(DeleteBehavior.Restrict);
        });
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

    private static void ConfigureEmailOutbox(ModelBuilder builder)
    {
        builder.Entity<EmailOutboxMessage>(entity =>
        {
            entity.HasKey(item => item.Id);
            entity.Property(item => item.RecipientUserId).HasMaxLength(450).IsRequired();
            entity.Property(item => item.RecipientRole).HasConversion<string>().HasMaxLength(32).IsRequired();
            entity.Property(item => item.Preference).HasConversion<string>().HasMaxLength(32).IsRequired();
            entity.Property(item => item.EventType).HasConversion<string>().HasMaxLength(40).IsRequired();
            entity.Property(item => item.Reference).HasMaxLength(80).IsRequired();
            entity.Property(item => item.Status).HasMaxLength(48).IsRequired();
            entity.Property(item => item.DeliveryStatus).HasConversion<string>().HasMaxLength(16).IsRequired();
            entity.Property(item => item.LastFailureCode).HasMaxLength(40);
            entity.Property(item => item.Version).IsConcurrencyToken();
            entity.HasIndex(item => new { item.SupplierEventId, item.RecipientUserId }).IsUnique();
            entity.HasIndex(item => new { item.DeliveryStatus, item.NextAttemptAtUtc });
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

    private static void ConfigureWarehouse(ModelBuilder builder)
    {
        builder.Entity<WarehouseZone>(entity =>
        {
            entity.HasKey(item => item.Id);
            entity.Property(item => item.WarehouseCode).HasMaxLength(32).IsRequired();
            entity.Property(item => item.Code).HasMaxLength(32).IsRequired();
            entity.Property(item => item.NormalizedCode).HasMaxLength(32).IsRequired();
            entity.Property(item => item.Name).HasMaxLength(160).IsRequired();
            entity.Property(item => item.Category).HasMaxLength(120).IsRequired();
            entity.Property(item => item.Emoji).HasMaxLength(16).IsRequired();
            entity.Property(item => item.Temperature).HasMaxLength(64).IsRequired();
            entity.Property(item => item.Aisles).HasMaxLength(64).IsRequired();
            entity.Property(item => item.AssignedStaff).HasMaxLength(120).IsRequired();
            entity.Property(item => item.Status).HasMaxLength(32).IsRequired();
            entity.Property(item => item.Description).HasMaxLength(500).IsRequired();
            entity.Property(item => item.Version).IsConcurrencyToken();
            entity.HasIndex(item => new { item.WarehouseCode, item.NormalizedCode }).IsUnique();
            entity.HasIndex(item => new { item.WarehouseCode, item.SortOrder });
        });

        builder.Entity<WarehouseShelfLocation>(entity =>
        {
            entity.HasKey(item => item.Id);
            entity.Property(item => item.WarehouseCode).HasMaxLength(32).IsRequired();
            entity.Property(item => item.LocationCode).HasMaxLength(40).IsRequired();
            entity.Property(item => item.NormalizedLocationCode).HasMaxLength(40).IsRequired();
            entity.Property(item => item.Rack).HasMaxLength(32).IsRequired();
            entity.Property(item => item.Shelf).HasMaxLength(32).IsRequired();
            entity.Property(item => item.Bin).HasMaxLength(32).IsRequired();
            entity.Property(item => item.Status).HasMaxLength(40).IsRequired();
            entity.Property(item => item.AssignedStaff).HasMaxLength(120).IsRequired();
            entity.Property(item => item.Version).IsConcurrencyToken();
            entity.HasIndex(item => new { item.WarehouseCode, item.NormalizedLocationCode }).IsUnique();
            entity.HasOne(item => item.Zone).WithMany(zone => zone.ShelfLocations)
                .HasForeignKey(item => item.ZoneId).OnDelete(DeleteBehavior.Restrict);
        });

        builder.Entity<WarehouseStockItem>(entity =>
        {
            entity.HasKey(item => item.Id);
            entity.Property(item => item.WarehouseCode).HasMaxLength(32).IsRequired();
            entity.Property(item => item.Sku).HasMaxLength(64).IsRequired();
            entity.Property(item => item.NormalizedSku).HasMaxLength(64).IsRequired();
            entity.Property(item => item.Barcode).HasMaxLength(64).IsRequired();
            entity.Property(item => item.Name).HasMaxLength(200).IsRequired();
            entity.Property(item => item.Category).HasMaxLength(120).IsRequired();
            entity.Property(item => item.Supplier).HasMaxLength(160).IsRequired();
            entity.Property(item => item.Rack).HasMaxLength(32).IsRequired();
            entity.Property(item => item.Bin).HasMaxLength(32).IsRequired();
            entity.Property(item => item.BatchNumber).HasMaxLength(64).IsRequired();
            entity.Property(item => item.UnitPriceLkr).HasPrecision(18, 2);
            entity.Property(item => item.StaffStorageStatus).HasMaxLength(32).IsRequired();
            entity.Property(item => item.Version).IsConcurrencyToken();
            entity.ToTable(table =>
            {
                table.HasCheckConstraint("CK_WarehouseStockItems_StockQty_NonNegative", "\"StockQty\" >= 0");
                table.HasCheckConstraint("CK_WarehouseStockItems_ReorderLevel_NonNegative", "\"ReorderLevel\" >= 0");
            });
            entity.HasIndex(item => new { item.WarehouseCode, item.NormalizedSku }).IsUnique();
            entity.HasIndex(item => new { item.WarehouseCode, item.Barcode });
            entity.HasOne(item => item.Zone).WithMany(zone => zone.StockItems)
                .HasForeignKey(item => item.ZoneId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(item => item.ShelfLocation).WithMany(shelf => shelf.StockItems)
                .HasForeignKey(item => item.ShelfLocationId).OnDelete(DeleteBehavior.SetNull);
        });

        builder.Entity<WarehouseAuditLog>(entity =>
        {
            entity.HasKey(item => item.Id);
            entity.Property(item => item.WarehouseCode).HasMaxLength(32).IsRequired();
            entity.Property(item => item.Type).HasMaxLength(32).IsRequired();
            entity.Property(item => item.Reference).HasMaxLength(64).IsRequired();
            entity.Property(item => item.Detail).HasMaxLength(500).IsRequired();
            entity.Property(item => item.Actor).HasMaxLength(120).IsRequired();
            entity.Property(item => item.Location).HasMaxLength(160).IsRequired();
            entity.HasIndex(item => new { item.WarehouseCode, item.CreatedAtUtc });
        });
    }

    private static void ConfigureWarehouseWorkflows(ModelBuilder builder)
    {
        builder.Entity<WarehouseBranchRequest>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.WarehouseCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.RequestCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.BranchName).HasMaxLength(120).IsRequired();
            entity.Property(x => x.BranchCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.RequestedDateLabel).HasMaxLength(64).IsRequired();
            entity.Property(x => x.Priority).HasMaxLength(24).IsRequired();
            entity.Property(x => x.Status).HasMaxLength(32).IsRequired();
            entity.Property(x => x.DestinationBay).HasMaxLength(64).IsRequired();
            entity.Property(x => x.Remarks).HasMaxLength(500);
            entity.Property(x => x.Version).IsConcurrencyToken();
            entity.HasIndex(x => new { x.WarehouseCode, x.RequestCode }).IsUnique();
            entity.HasIndex(x => x.BranchEntryGroupId);
        });

        builder.Entity<WarehouseStockEntryRecord>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.WarehouseCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.Sku).HasMaxLength(64).IsRequired();
            entity.Property(x => x.Barcode).HasMaxLength(64).IsRequired();
            entity.Property(x => x.ProductName).HasMaxLength(200).IsRequired();
            entity.Property(x => x.EntryType).HasMaxLength(32).IsRequired();
            entity.Property(x => x.UnitPriceLkr).HasPrecision(18, 2);
            entity.Property(x => x.TotalPriceLkr).HasPrecision(18, 2);
            entity.Property(x => x.ExpiryDate).HasMaxLength(32).IsRequired();
            entity.Property(x => x.ZoneCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.LocationSummary).HasMaxLength(160).IsRequired();
            entity.Property(x => x.Actor).HasMaxLength(120).IsRequired();
            entity.Property(x => x.Notes).HasMaxLength(500).IsRequired();
            entity.HasIndex(x => new { x.WarehouseCode, x.Sku });
        });

        builder.Entity<WarehouseAuditCodeRecord>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.WarehouseCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.EventCode).HasMaxLength(32).IsRequired();
            entity.HasIndex(x => x.WarehouseCode);
        });

        builder.Entity<WarehouseBranchRequestItem>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Sku).HasMaxLength(64).IsRequired();
            entity.Property(x => x.ProductName).HasMaxLength(200).IsRequired();
            entity.HasOne(x => x.BranchRequest).WithMany(r => r.Items)
                .HasForeignKey(x => x.BranchRequestId).OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<WarehousePickingTask>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.WarehouseCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.TaskCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.RequestCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.BranchName).HasMaxLength(120).IsRequired();
            entity.Property(x => x.BranchCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.Department).HasMaxLength(120).IsRequired();
            entity.Property(x => x.AssignedStaff).HasMaxLength(120).IsRequired();
            entity.Property(x => x.ProductName).HasMaxLength(200).IsRequired();
            entity.Property(x => x.Sku).HasMaxLength(64).IsRequired();
            entity.Property(x => x.Barcode).HasMaxLength(64).IsRequired();
            entity.Property(x => x.BatchNumber).HasMaxLength(64).IsRequired();
            entity.Property(x => x.ExpiryDate).HasMaxLength(32).IsRequired();
            entity.Property(x => x.StorageLocation).HasMaxLength(160).IsRequired();
            entity.Property(x => x.RackShelf).HasMaxLength(120).IsRequired();
            entity.Property(x => x.Status).HasMaxLength(32).IsRequired();
            entity.Property(x => x.PackingSlipId).HasMaxLength(40);
            entity.Property(x => x.DiscrepancyNote).HasMaxLength(500);
            entity.Property(x => x.Version).IsConcurrencyToken();
            entity.HasIndex(x => new { x.WarehouseCode, x.TaskCode }).IsUnique();
            entity.HasIndex(x => x.RequestCode);
        });

        builder.Entity<WarehouseRelocationTask>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.WarehouseCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.TaskCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.Sku).HasMaxLength(64).IsRequired();
            entity.Property(x => x.ProductName).HasMaxLength(200).IsRequired();
            entity.Property(x => x.Title).HasMaxLength(200).IsRequired();
            entity.Property(x => x.SourceLocation).HasMaxLength(160).IsRequired();
            entity.Property(x => x.DestLocation).HasMaxLength(160).IsRequired();
            entity.Property(x => x.BatchNumber).HasMaxLength(64).IsRequired();
            entity.Property(x => x.Status).HasMaxLength(40).IsRequired();
            entity.Property(x => x.PriorityTone).HasMaxLength(16).IsRequired();
            entity.Property(x => x.AssignedStaff).HasMaxLength(120).IsRequired();
            entity.Property(x => x.Version).IsConcurrencyToken();
            entity.HasIndex(x => new { x.WarehouseCode, x.TaskCode }).IsUnique();
        });

        builder.Entity<WarehouseStaffTask>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.WarehouseCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.TaskCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.Title).HasMaxLength(200).IsRequired();
            entity.Property(x => x.Detail).HasMaxLength(400).IsRequired();
            entity.Property(x => x.Status).HasMaxLength(32).IsRequired();
            entity.Property(x => x.Tone).HasMaxLength(16).IsRequired();
            entity.Property(x => x.ReferenceCode).HasMaxLength(64);
            entity.Property(x => x.Version).IsConcurrencyToken();
            entity.HasIndex(x => new { x.WarehouseCode, x.TaskCode }).IsUnique();
        });

        builder.Entity<WarehouseStockAdjustment>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.WarehouseCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.AdjustmentCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.Sku).HasMaxLength(64).IsRequired();
            entity.Property(x => x.ProductName).HasMaxLength(200).IsRequired();
            entity.Property(x => x.Location).HasMaxLength(160).IsRequired();
            entity.Property(x => x.Reason).HasMaxLength(80).IsRequired();
            entity.Property(x => x.DateLabel).HasMaxLength(64).IsRequired();
            entity.Property(x => x.ReportedBy).HasMaxLength(120).IsRequired();
            entity.Property(x => x.Status).HasMaxLength(32).IsRequired();
            entity.Property(x => x.Version).IsConcurrencyToken();
            entity.HasIndex(x => new { x.WarehouseCode, x.AdjustmentCode }).IsUnique();
        });

        builder.Entity<WarehouseExceptionRecord>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.WarehouseCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.ExceptionCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.Sku).HasMaxLength(64).IsRequired();
            entity.Property(x => x.ProductName).HasMaxLength(200).IsRequired();
            entity.Property(x => x.Zone).HasMaxLength(160).IsRequired();
            entity.Property(x => x.ExceptionType).HasMaxLength(64).IsRequired();
            entity.Property(x => x.Severity).HasMaxLength(24).IsRequired();
            entity.Property(x => x.Source).HasMaxLength(40).IsRequired();
            entity.Property(x => x.BatchNumber).HasMaxLength(64).IsRequired();
            entity.Property(x => x.Supplier).HasMaxLength(160);
            entity.Property(x => x.ExpiryDate).HasMaxLength(32);
            entity.Property(x => x.ReportedDateLabel).HasMaxLength(64).IsRequired();
            entity.Property(x => x.ReportedBy).HasMaxLength(120).IsRequired();
            entity.Property(x => x.ManagerStatus).HasMaxLength(32).IsRequired();
            entity.Property(x => x.StaffStatus).HasMaxLength(32).IsRequired();
            entity.Property(x => x.Notes).HasMaxLength(1000).IsRequired();
            entity.Property(x => x.ActionRequired).HasMaxLength(500).IsRequired();
            entity.Property(x => x.Version).IsConcurrencyToken();
            entity.HasIndex(x => new { x.WarehouseCode, x.ExceptionCode }).IsUnique();
        });

        builder.Entity<WarehouseManagerInstruction>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.WarehouseCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.InstructionCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.Title).HasMaxLength(200).IsRequired();
            entity.Property(x => x.ProductName).HasMaxLength(200).IsRequired();
            entity.Property(x => x.Detail).HasMaxLength(400).IsRequired();
            entity.Property(x => x.Tag).HasMaxLength(64).IsRequired();
            entity.Property(x => x.ActionLabel).HasMaxLength(64).IsRequired();
            entity.Property(x => x.Tone).HasMaxLength(16).IsRequired();
            entity.Property(x => x.Note).HasMaxLength(500).IsRequired();
            entity.HasIndex(x => new { x.WarehouseCode, x.InstructionCode }).IsUnique();
        });

        builder.Entity<WarehouseSopScorecard>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.WarehouseCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.Department).HasMaxLength(120).IsRequired();
            entity.Property(x => x.Symbol).HasMaxLength(16).IsRequired();
            entity.Property(x => x.Score).HasMaxLength(16).IsRequired();
            entity.Property(x => x.MaxScore).HasMaxLength(16).IsRequired();
            entity.Property(x => x.Status).HasMaxLength(40).IsRequired();
            entity.Property(x => x.Movement).HasMaxLength(40).IsRequired();
            entity.Property(x => x.Zones).HasMaxLength(200).IsRequired();
            entity.Property(x => x.KeyFocus).HasMaxLength(500).IsRequired();
            entity.HasIndex(x => new { x.WarehouseCode, x.Department }).IsUnique();
        });

        builder.Entity<WarehouseSopFinding>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.WarehouseCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.FindingCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.Title).HasMaxLength(200).IsRequired();
            entity.Property(x => x.Criterion).HasMaxLength(200).IsRequired();
            entity.Property(x => x.Department).HasMaxLength(120).IsRequired();
            entity.Property(x => x.Zone).HasMaxLength(160).IsRequired();
            entity.Property(x => x.ManagerStatus).HasMaxLength(40).IsRequired();
            entity.Property(x => x.StaffStatus).HasMaxLength(40).IsRequired();
            entity.Property(x => x.AssignedStaff).HasMaxLength(120).IsRequired();
            entity.Property(x => x.ActionLabel).HasMaxLength(64).IsRequired();
            entity.Property(x => x.ContainmentAction).HasMaxLength(500);
            entity.Property(x => x.EvidenceNote).HasMaxLength(1000);
            entity.Property(x => x.EvidenceSubmittedAt).HasMaxLength(64);
            entity.Property(x => x.Version).IsConcurrencyToken();
            entity.HasIndex(x => new { x.WarehouseCode, x.FindingCode }).IsUnique();
        });

        builder.Entity<WarehouseStaffMemberRecord>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.WarehouseCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.EmployeeCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.Name).HasMaxLength(120).IsRequired();
            entity.Property(x => x.Username).HasMaxLength(120).IsRequired();
            entity.Property(x => x.RoleTitle).HasMaxLength(80).IsRequired();
            entity.Property(x => x.Zone).HasMaxLength(120).IsRequired();
            entity.Property(x => x.Shift).HasMaxLength(32).IsRequired();
            entity.Property(x => x.Status).HasMaxLength(32).IsRequired();
            entity.Property(x => x.Phone).HasMaxLength(40).IsRequired();
            entity.Property(x => x.Email).HasMaxLength(160).IsRequired();
            entity.HasIndex(x => new { x.WarehouseCode, x.EmployeeCode }).IsUnique();
        });

        builder.Entity<WarehouseNotificationRecord>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.WarehouseCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.TargetRole).HasMaxLength(32).IsRequired();
            entity.Property(x => x.Title).HasMaxLength(200).IsRequired();
            entity.Property(x => x.Detail).HasMaxLength(500).IsRequired();
            entity.Property(x => x.TimeLabel).HasMaxLength(64).IsRequired();
            entity.Property(x => x.Tone).HasMaxLength(16).IsRequired();
            entity.Property(x => x.Symbol).HasMaxLength(16).IsRequired();
            entity.Property(x => x.CategoryAccent).HasMaxLength(24).IsRequired();
            entity.Property(x => x.TargetPage).HasMaxLength(32);
        });

        builder.Entity<WarehouseChatConversation>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.WarehouseCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.Slug).HasMaxLength(120).IsRequired();
            entity.Property(x => x.ParticipantAUsername).HasMaxLength(120).IsRequired();
            entity.Property(x => x.ParticipantBUsername).HasMaxLength(120).IsRequired();
            entity.Property(x => x.ParticipantBName).HasMaxLength(120).IsRequired();
            entity.Property(x => x.ParticipantBRole).HasMaxLength(80).IsRequired();
            entity.Property(x => x.Initials).HasMaxLength(8).IsRequired();
            entity.Property(x => x.LastSnippet).HasMaxLength(500).IsRequired();
            entity.HasIndex(x => new { x.WarehouseCode, x.Slug }).IsUnique();
        });

        builder.Entity<WarehouseChatMessage>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.SenderUsername).HasMaxLength(120).IsRequired();
            entity.Property(x => x.Body).HasMaxLength(2000).IsRequired();
            entity.HasOne(x => x.Conversation).WithMany(c => c.Messages)
                .HasForeignKey(x => x.ConversationId).OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<WarehouseUserProfile>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Username).HasMaxLength(120).IsRequired();
            entity.Property(x => x.Role).HasMaxLength(40).IsRequired();
            entity.Property(x => x.FirstName).HasMaxLength(80).IsRequired();
            entity.Property(x => x.MiddleName).HasMaxLength(80).IsRequired();
            entity.Property(x => x.LastName).HasMaxLength(80).IsRequired();
            entity.Property(x => x.DisplayName).HasMaxLength(120).IsRequired();
            entity.Property(x => x.EmployeeId).HasMaxLength(40).IsRequired();
            entity.Property(x => x.Facility).HasMaxLength(120).IsRequired();
            entity.Property(x => x.FacilityCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.Email).HasMaxLength(160).IsRequired();
            entity.Property(x => x.Phone).HasMaxLength(40).IsRequired();
            entity.Property(x => x.Address).HasMaxLength(300).IsRequired();
            entity.Property(x => x.City).HasMaxLength(80).IsRequired();
            entity.Property(x => x.Province).HasMaxLength(80).IsRequired();
            entity.Property(x => x.BirthDate).HasMaxLength(32).IsRequired();
            entity.Property(x => x.Nic).HasMaxLength(32).IsRequired();
            entity.Property(x => x.Gender).HasMaxLength(24).IsRequired();
            entity.Property(x => x.HomeTown).HasMaxLength(80).IsRequired();
            entity.Property(x => x.Age).HasMaxLength(16).IsRequired();
            entity.Property(x => x.ShiftHours).HasMaxLength(64).IsRequired();
            entity.Property(x => x.AssignedZones).HasMaxLength(200).IsRequired();
            entity.Property(x => x.JoinedDate).HasMaxLength(64).IsRequired();
            entity.Property(x => x.ThemePreference).HasMaxLength(16).IsRequired();
            entity.HasIndex(x => x.Username).IsUnique();
        });

        builder.Entity<WarehouseReplenishmentRequest>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.WarehouseCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.ReplenishmentCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.ItemsSummary).HasMaxLength(300).IsRequired();
            entity.Property(x => x.QuantitiesSummary).HasMaxLength(120).IsRequired();
            entity.Property(x => x.DateLabel).HasMaxLength(64).IsRequired();
            entity.Property(x => x.PurchasingOfficer).HasMaxLength(120).IsRequired();
            entity.Property(x => x.Status).HasMaxLength(32).IsRequired();
            entity.Property(x => x.Notes).HasMaxLength(500).IsRequired();
            entity.HasIndex(x => new { x.WarehouseCode, x.ReplenishmentCode }).IsUnique();
        });

        builder.Entity<WarehouseGoodsReceipt>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.WarehouseCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.ReceiptCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.LinkedReference).HasMaxLength(120).IsRequired();
            entity.Property(x => x.SupplierName).HasMaxLength(160).IsRequired();
            entity.Property(x => x.ItemsSummary).HasMaxLength(300).IsRequired();
            entity.Property(x => x.QuantitiesSummary).HasMaxLength(120).IsRequired();
            entity.Property(x => x.ReceivedDateLabel).HasMaxLength(64).IsRequired();
            entity.Property(x => x.ReceivedBy).HasMaxLength(120).IsRequired();
            entity.Property(x => x.Status).HasMaxLength(32).IsRequired();
            entity.HasIndex(x => new { x.WarehouseCode, x.ReceiptCode }).IsUnique();
        });

        builder.Entity<WarehouseGoodsReceiptLine>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Sku).HasMaxLength(64).IsRequired();
            entity.Property(x => x.ProductName).HasMaxLength(200).IsRequired();
            entity.HasOne(x => x.GoodsReceipt).WithMany(r => r.Lines)
                .HasForeignKey(x => x.GoodsReceiptId).OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<WarehouseKpiRevisionRequest>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.WarehouseCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.KpiCode).HasMaxLength(64).IsRequired();
            entity.Property(x => x.KpiName).HasMaxLength(160).IsRequired();
            entity.Property(x => x.CurrentTarget).HasPrecision(18, 2);
            entity.Property(x => x.RequestedTarget).HasPrecision(18, 2);
            entity.Property(x => x.Reason).HasMaxLength(500).IsRequired();
            entity.Property(x => x.RequestedBy).HasMaxLength(120).IsRequired();
            entity.Property(x => x.Status).HasMaxLength(32).IsRequired();
        });

        builder.Entity<WarehouseSupplyAdjustmentRequest>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.WarehouseCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.RequestCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.ProductSummary).HasMaxLength(200).IsRequired();
            entity.Property(x => x.CurrentQtyLabel).HasMaxLength(64).IsRequired();
            entity.Property(x => x.RequestedQtyLabel).HasMaxLength(64).IsRequired();
            entity.Property(x => x.DeliveryFrequency).HasMaxLength(40).IsRequired();
            entity.Property(x => x.EffectiveDate).HasMaxLength(64).IsRequired();
            entity.Property(x => x.Reason).HasMaxLength(500).IsRequired();
            entity.Property(x => x.RequestedBy).HasMaxLength(120).IsRequired();
            entity.Property(x => x.Status).HasMaxLength(32).IsRequired();
            entity.HasIndex(x => new { x.WarehouseCode, x.RequestCode }).IsUnique();
        });

        builder.Entity<WarehouseSopChecklistItem>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.WarehouseCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.Code).HasMaxLength(32).IsRequired();
            entity.Property(x => x.Title).HasMaxLength(200).IsRequired();
            entity.Property(x => x.Description).HasMaxLength(500).IsRequired();
            entity.Property(x => x.UpdatedBy).HasMaxLength(120).IsRequired();
            entity.HasIndex(x => new { x.WarehouseCode, x.Code }).IsUnique();
        });

        builder.Entity<WarehouseRegularPurchaseSchedule>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.WarehouseCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.ScheduleCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.ItemSku).HasMaxLength(64).IsRequired();
            entity.Property(x => x.ItemName).HasMaxLength(200).IsRequired();
            entity.Property(x => x.Quantity).HasPrecision(18, 2);
            entity.Property(x => x.Unit).HasMaxLength(24).IsRequired();
            entity.Property(x => x.LastDeliveryStatus).HasMaxLength(32).IsRequired();
            entity.Property(x => x.LastDeliveryDate).HasMaxLength(32).IsRequired();
            entity.Property(x => x.PurchasingOfficer).HasMaxLength(120).IsRequired();
            entity.Property(x => x.PurchasingStatus).HasMaxLength(32).IsRequired();
            entity.Property(x => x.Notes).HasMaxLength(500).IsRequired();
            entity.Property(x => x.UpdatedBy).HasMaxLength(120).IsRequired();
            entity.HasIndex(x => new { x.WarehouseCode, x.ScheduleCode }).IsUnique();
        });

        builder.Entity<WarehouseProductExpiryRule>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.WarehouseCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.Sku).HasMaxLength(64).IsRequired();
            entity.Property(x => x.UpdatedBy).HasMaxLength(120).IsRequired();
            entity.HasIndex(x => new { x.WarehouseCode, x.Sku }).IsUnique();
        });

        builder.Entity<WarehouseExceptionDisposition>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.WarehouseCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.DispositionCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.DispositionType).HasMaxLength(24).IsRequired();
            entity.Property(x => x.ExceptionId).HasMaxLength(64).IsRequired();
            entity.Property(x => x.Sku).HasMaxLength(64).IsRequired();
            entity.Property(x => x.ProductName).HasMaxLength(200).IsRequired();
            entity.Property(x => x.OriginalUnitPriceLkr).HasPrecision(18, 2);
            entity.Property(x => x.DiscountedUnitPriceLkr).HasPrecision(18, 2);
            entity.Property(x => x.TargetOrOrganization).HasMaxLength(160).IsRequired();
            entity.Property(x => x.Reason).HasMaxLength(240).IsRequired();
            entity.Property(x => x.Notes).HasMaxLength(500).IsRequired();
            entity.Property(x => x.ExpiryDate).HasMaxLength(32).IsRequired();
            entity.Property(x => x.DateLabel).HasMaxLength(32).IsRequired();
            entity.Property(x => x.Status).HasMaxLength(48).IsRequired();
            entity.Property(x => x.CreatedBy).HasMaxLength(120).IsRequired();
            entity.HasIndex(x => new { x.WarehouseCode, x.DispositionCode }).IsUnique();
        });

        builder.Entity<WarehouseExceptionDisposal>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.WarehouseCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.DisposalCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.ExceptionId).HasMaxLength(64).IsRequired();
            entity.Property(x => x.Sku).HasMaxLength(64).IsRequired();
            entity.Property(x => x.ProductName).HasMaxLength(200).IsRequired();
            entity.Property(x => x.DisposalMethod).HasMaxLength(160).IsRequired();
            entity.Property(x => x.Reason).HasMaxLength(240).IsRequired();
            entity.Property(x => x.Notes).HasMaxLength(500).IsRequired();
            entity.Property(x => x.ExpiryDate).HasMaxLength(32).IsRequired();
            entity.Property(x => x.DateLabel).HasMaxLength(32).IsRequired();
            entity.Property(x => x.Status).HasMaxLength(48).IsRequired();
            entity.Property(x => x.CreatedBy).HasMaxLength(120).IsRequired();
            entity.HasIndex(x => new { x.WarehouseCode, x.DisposalCode }).IsUnique();
        });

        builder.Entity<WarehouseAdjustmentHistoryRecord>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.WarehouseCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.AdjustmentCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.Sku).HasMaxLength(64).IsRequired();
            entity.Property(x => x.ProductName).HasMaxLength(200).IsRequired();
            entity.Property(x => x.Location).HasMaxLength(160).IsRequired();
            entity.Property(x => x.Reason).HasMaxLength(300).IsRequired();
            entity.Property(x => x.DateLabel).HasMaxLength(48).IsRequired();
            entity.Property(x => x.ReportedBy).HasMaxLength(120).IsRequired();
            entity.Property(x => x.ActionBy).HasMaxLength(120).IsRequired();
            entity.Property(x => x.ActionType).HasMaxLength(32).IsRequired();
            entity.Property(x => x.Status).HasMaxLength(32).IsRequired();
            entity.HasIndex(x => new { x.WarehouseCode, x.RecordedAtUtc });
        });

        builder.Entity<WarehouseExceptionDecisionHistoryRecord>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.WarehouseCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.ExceptionCode).HasMaxLength(64).IsRequired();
            entity.Property(x => x.IssueCategory).HasMaxLength(24).IsRequired();
            entity.Property(x => x.CategoryLabel).HasMaxLength(64).IsRequired();
            entity.Property(x => x.Sku).HasMaxLength(64).IsRequired();
            entity.Property(x => x.ProductName).HasMaxLength(200).IsRequired();
            entity.Property(x => x.Unit).HasMaxLength(32).IsRequired();
            entity.Property(x => x.Supplier).HasMaxLength(160).IsRequired();
            entity.Property(x => x.Location).HasMaxLength(160).IsRequired();
            entity.Property(x => x.Reason).HasMaxLength(300).IsRequired();
            entity.Property(x => x.ExpiryDate).HasMaxLength(32).IsRequired();
            entity.Property(x => x.ReportedBy).HasMaxLength(120).IsRequired();
            entity.Property(x => x.DecidedBy).HasMaxLength(120).IsRequired();
            entity.Property(x => x.DecisionStatus).HasMaxLength(32).IsRequired();
            entity.Property(x => x.Notes).HasMaxLength(500).IsRequired();
            entity.Property(x => x.DateLabel).HasMaxLength(48).IsRequired();
            entity.HasIndex(x => new { x.WarehouseCode, x.RecordedAtUtc });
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
