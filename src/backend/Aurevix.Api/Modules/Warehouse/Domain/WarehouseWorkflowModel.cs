using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse.Domain;

/// <summary>Tables of the daily warehouse work: requests, tasks, exceptions, receipts, reports and profiles.</summary>
internal static class WarehouseWorkflowModel
{
    internal static void Configure(ModelBuilder builder)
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

        builder.Entity<WarehouseBranchRequestItem>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Sku).HasMaxLength(64).IsRequired();
            entity.Property(x => x.ProductName).HasMaxLength(200).IsRequired();
            entity
                .HasOne(x => x.BranchRequest)
                .WithMany(r => r.Items)
                .HasForeignKey(x => x.BranchRequestId)
                .OnDelete(DeleteBehavior.Cascade);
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
            entity
                .HasOne(x => x.Conversation)
                .WithMany(c => c.Messages)
                .HasForeignKey(x => x.ConversationId)
                .OnDelete(DeleteBehavior.Cascade);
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
            entity
                .HasOne(x => x.GoodsReceipt)
                .WithMany(r => r.Lines)
                .HasForeignKey(x => x.GoodsReceiptId)
                .OnDelete(DeleteBehavior.Cascade);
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
    }
}
