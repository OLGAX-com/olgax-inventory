using Aurevix.Api.Auth;
using Aurevix.Api.Modules.Admin.Access;
using Aurevix.Api.Modules.Admin.MasterData;
using Aurevix.Api.Modules.Branch;
using Aurevix.Api.Modules.Purchasing.Opportunities;
using Aurevix.Api.Modules.Purchasing.Orders;
using Aurevix.Api.Modules.Purchasing.Preferences;
using Aurevix.Api.Modules.Purchasing.Quotations;
using Aurevix.Api.Modules.Supplier;
using Aurevix.Api.Modules.Warehouse.Domain;
using Aurevix.Api.Shared.Chat.Models;
using Aurevix.Api.Shared.Email;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Data;

public class ApplicationDbContext : IdentityDbContext<ApplicationUser>
{
    public DbSet<SupplierProfile> SupplierProfiles => Set<SupplierProfile>();
    public DbSet<SupplierOrder> SupplierOrders => Set<SupplierOrder>();
    public DbSet<SupplierOrderPrice> SupplierOrderPrices => Set<SupplierOrderPrice>();
    public DbSet<SupplierEvent> SupplierEvents => Set<SupplierEvent>();
    public DbSet<SupplierProposal> SupplierProposals => Set<SupplierProposal>();
    public DbSet<SupplierProposalLine> SupplierProposalLines => Set<SupplierProposalLine>();
    public DbSet<SupplierReturn> SupplierReturns => Set<SupplierReturn>();
    public DbSet<SupplierDeliveryNote> SupplierDeliveryNotes => Set<SupplierDeliveryNote>();
    public DbSet<SupplierDeliveryNoteLine> SupplierDeliveryNoteLines => Set<SupplierDeliveryNoteLine>();
    public DbSet<SupplierOffer> SupplierOffers => Set<SupplierOffer>();
    public DbSet<SupplierOfferRevision> SupplierOfferRevisions => Set<SupplierOfferRevision>();
    public DbSet<AuthenticationSession> AuthenticationSessions => Set<AuthenticationSession>();
    public DbSet<AuditEvent> AuditEvents => Set<AuditEvent>();
    public DbSet<VerificationChallenge> VerificationChallenges => Set<VerificationChallenge>();
    public DbSet<PasswordResetTicket> PasswordResetTickets => Set<PasswordResetTicket>();
    public DbSet<BranchMember> BranchMembers => Set<BranchMember>();
    public DbSet<BranchStock> BranchStocks => Set<BranchStock>();
    public DbSet<BranchRequestEvent> BranchRequestEvents => Set<BranchRequestEvent>();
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
    public DbSet<PurchasingQuotationHistoryLine> PurchasingQuotationHistoryLines =>
        Set<PurchasingQuotationHistoryLine>();
    public DbSet<LowStockOpportunity> LowStockOpportunities => Set<LowStockOpportunity>();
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
    public DbSet<WarehouseSupplyAdjustmentRequest> WarehouseSupplyAdjustmentRequests =>
        Set<WarehouseSupplyAdjustmentRequest>();
    public DbSet<WarehouseSopChecklistItem> WarehouseSopChecklistItems => Set<WarehouseSopChecklistItem>();
    public DbSet<WarehouseRegularPurchaseSchedule> WarehouseRegularPurchaseSchedules =>
        Set<WarehouseRegularPurchaseSchedule>();
    public DbSet<WarehouseProductExpiryRule> WarehouseProductExpiryRules => Set<WarehouseProductExpiryRule>();
    public DbSet<WarehouseExceptionDisposition> WarehouseExceptionDispositions =>
        Set<WarehouseExceptionDisposition>();
    public DbSet<WarehouseExceptionDisposal> WarehouseExceptionDisposals => Set<WarehouseExceptionDisposal>();
    public DbSet<WarehouseStockEntryRecord> WarehouseStockEntries => Set<WarehouseStockEntryRecord>();
    public DbSet<WarehouseAdjustmentHistoryRecord> WarehouseAdjustmentHistories =>
        Set<WarehouseAdjustmentHistoryRecord>();
    public DbSet<WarehouseExceptionDecisionHistoryRecord> WarehouseExceptionDecisionHistories =>
        Set<WarehouseExceptionDecisionHistoryRecord>();
    public DbSet<WarehouseAuditCodeRecord> WarehouseAuditCodes => Set<WarehouseAuditCodeRecord>();
    public DbSet<WarehouseStaffDutySchedule> WarehouseStaffDutySchedules =>
        Set<WarehouseStaffDutySchedule>();
    public DbSet<ChatConversation> ChatConversations => Set<ChatConversation>();
    public DbSet<ChatParticipant> ChatParticipants => Set<ChatParticipant>();
    public DbSet<ChatMessage> ChatMessages => Set<ChatMessage>();

    public ApplicationDbContext(DbContextOptions<ApplicationDbContext> options)
        : base(options) { }

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);
        BranchModel.Configure(builder);
        AdminAccessModel.Configure(builder);
        AuthenticationModel.Configure(builder);
        PurchaseOrderModel.Configure(builder);
        PurchasingQuotationModel.Configure(builder);
        SupplierModel.Configure(builder);
        LowStockOpportunityModel.Configure(builder);
        PurchasingPreferenceModel.Configure(builder);
        EmailOutboxModel.Configure(builder);
        MasterDataModel.Configure(builder);
        WarehouseInventoryModel.Configure(builder);
        WarehouseWorkflowModel.Configure(builder);
        ChatModel.Configure(builder);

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

        builder.Entity<WarehouseStaffDutySchedule>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.WarehouseCode).HasMaxLength(32).IsRequired();
            entity.Property(x => x.StaffUsername).HasMaxLength(120).IsRequired();
            entity.Property(x => x.StaffId).HasMaxLength(64).IsRequired();
            entity.Property(x => x.StaffName).HasMaxLength(160).IsRequired();
            entity.Property(x => x.WorkingHours).HasMaxLength(80).IsRequired();
            entity.Property(x => x.WorkingDays).HasMaxLength(120).IsRequired();
            entity.Property(x => x.AssignedDutiesJson).HasMaxLength(4000).IsRequired();
            entity.Property(x => x.UpdatedBy).HasMaxLength(120).IsRequired();
            entity.HasIndex(x => new { x.WarehouseCode, x.StaffUsername }).IsUnique();
        });
    }

    // Identity writes revoke affected sessions in the same SaveChanges transaction.
    // A remove/re-add or deactivate/reactivate cannot restore an old session.
    private HashSet<string> ChangedUsers()
    {
        ChangeTracker.DetectChanges();
        var ids = ChangeTracker
            .Entries<ApplicationUser>()
            .Where(entry =>
                entry.State == EntityState.Modified
                && new[]
                {
                    nameof(ApplicationUser.IsActive),
                    nameof(ApplicationUser.SecurityStamp),
                    nameof(ApplicationUser.PasswordHash),
                    nameof(ApplicationUser.TwoFactorEnabled),
                    nameof(ApplicationUser.UserName),
                    nameof(ApplicationUser.LockoutEnd),
                    nameof(ApplicationUser.Email),
                    nameof(ApplicationUser.NormalizedEmail),
                    nameof(ApplicationUser.EmailConfirmed),
                    nameof(ApplicationUser.AccountSetup),
                }.Any(property =>
                    entry.Property(property).IsModified
                    && !Equals(entry.Property(property).OriginalValue, entry.Property(property).CurrentValue)
                )
            )
            .Select(entry => entry.Entity.Id)
            .ToHashSet();
        ids.UnionWith(
            ChangeTracker
                .Entries<IdentityUserRole<string>>()
                .Where(entry => entry.State is EntityState.Added or EntityState.Deleted)
                .Select(entry => entry.Entity.UserId)
        );
        ids.UnionWith(
            ChangeTracker
                .Entries<UserLocationAssignment>()
                .Where(entry => entry.State is EntityState.Added or EntityState.Modified or EntityState.Deleted)
                .Select(entry => entry.Entity.UserId)
        );
        ids.UnionWith(
            ChangeTracker
                .Entries<BranchMember>()
                .Where(entry =>
                    entry.State is EntityState.Added or EntityState.Deleted
                    || entry.State == EntityState.Modified
                        && entry.Property(member => member.LocationId).IsModified
                        && entry.Property(member => member.LocationId).OriginalValue != entry.Entity.LocationId
                )
                .Select(entry => entry.Entity.UserId)
        );
        return ids;
    }

    private string[] ChangedRoles() =>
        ChangeTracker
            .Entries<IdentityRole>()
            .Where(entry =>
                entry.State == EntityState.Deleted
                || entry.State == EntityState.Modified
                    && entry.Property(role => role.Name).IsModified
                    && entry.Property(role => role.Name).OriginalValue != entry.Entity.Name
            )
            .Select(entry => entry.Entity.Id)
            .ToArray();

    // History must stay as it was saved, so any code that tries to change or delete a revision fails here.
    private void EnsureHistoryIsAppendOnly()
    {
        ChangeTracker.DetectChanges();
        if (IsRewritten<PurchaseOrderRevision>() || IsRewritten<PurchaseOrderRevisionLine>())
            throw new InvalidOperationException("Purchasing Draft revision snapshots are append-only.");
        if (IsRewritten<PurchasingQuotationHistory>() || IsRewritten<PurchasingQuotationHistoryLine>())
            throw new InvalidOperationException("Purchasing quotation history snapshots are append-only.");
    }

    private bool IsRewritten<T>()
        where T : class =>
        ChangeTracker.Entries<T>().Any(entry => entry.State is EntityState.Modified or EntityState.Deleted);

    public override async Task<int> SaveChangesAsync(
        bool acceptAllChangesOnSuccess,
        CancellationToken cancellationToken = default
    )
    {
        EnsureHistoryIsAppendOnly();
        var users = ChangedUsers();
        var roles = ChangedRoles();
        if (roles.Length > 0)
            users.UnionWith(await UsersInRoles(roles).ToListAsync(cancellationToken));
        if (users.Count > 0)
            Revoke(await ActiveSessions(users).ToListAsync(cancellationToken));
        return await base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken);
    }

    public override int SaveChanges(bool acceptAllChangesOnSuccess)
    {
        EnsureHistoryIsAppendOnly();
        var users = ChangedUsers();
        var roles = ChangedRoles();
        if (roles.Length > 0)
            users.UnionWith(UsersInRoles(roles).ToList());
        if (users.Count > 0)
            Revoke(ActiveSessions(users).ToList());
        return base.SaveChanges(acceptAllChangesOnSuccess);
    }

    private IQueryable<string> UsersInRoles(string[] roles) =>
        UserRoles.Where(link => roles.Contains(link.RoleId)).Select(link => link.UserId);

    private IQueryable<AuthenticationSession> ActiveSessions(HashSet<string> users) =>
        AuthenticationSessions.Where(session => users.Contains(session.UserId) && session.RevokedAtUtc == null);

    private static void Revoke(IEnumerable<AuthenticationSession> sessions)
    {
        foreach (var session in sessions)
            session.RevokedAtUtc = DateTimeOffset.UtcNow;
    }
}
