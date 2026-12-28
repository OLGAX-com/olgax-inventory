using System.ComponentModel.DataAnnotations;

namespace Aurevix.Api.Modules.Warehouse.Contracts;

public sealed record BranchRequestItemDto(string Sku, string Name, int Qty,
    int AvailableQty = 0, int? RequestedQty = null, int FulfilledQty = 0);

public sealed record BranchRequestDto(
    string Id,
    string BranchName,
    string BranchCode,
    string RequestedDate,
    IReadOnlyList<BranchRequestItemDto> Items,
    int TotalUnits,
    string Priority,
    string Status,
    string DestinationBay,
    string? Remarks,
    string? ApprovedAt = null,
    DateTimeOffset? ApprovedAtUtc = null,
    Guid? GroupId = null,
    string? Title = null,
    string? RequestedBy = null,
    DateOnly? RequiredOn = null,
    string? Reason = null,
    string? AdditionalNotes = null);

public sealed record PickingTaskDto(
    string Id,
    string RequestId,
    string BranchName,
    string BranchCode,
    string Department,
    string AssignedStaff,
    string ProductName,
    string Sku,
    string Barcode,
    string BatchNumber,
    string ExpiryDate,
    string StorageLocation,
    string RackShelf,
    int ApprovedQty,
    int PickedQty,
    int RemainingQty,
    string Status,
    int Progress,
    bool FefoCompliant,
    string? PackingSlipId,
    string? DiscrepancyNote,
    string? StartedAt = null,
    DateTimeOffset? StartedAtUtc = null,
    string? CompletedAt = null,
    DateTimeOffset? CompletedAtUtc = null,
    string? DispatchedAt = null,
    DateTimeOffset? DispatchedAtUtc = null);

public sealed record RelocationTaskDto(
    string Id,
    string Sku,
    string Product,
    string Title,
    string SourceLocation,
    string DestLocation,
    int Qty,
    string Batch,
    string Status,
    string PriorityTone,
    string AssignedStaff);

public sealed record StaffTaskDto(
    string Id,
    string Title,
    string Detail,
    string Status,
    string Tone,
    string? Reference);

public sealed record StockAdjustmentDto(
    string Id,
    string Sku,
    string Product,
    string Location,
    int RecordedQty,
    int CountedQty,
    int Variance,
    string Reason,
    string Date,
    string ReportedBy,
    string Status,
    DateTimeOffset? CreatedAtUtc = null,
    string? ReportedByName = null);

public sealed record ExceptionRecordDto(
    string Id,
    string Sku,
    string Product,
    string Zone,
    string Type,
    string Severity,
    string Source,
    string Batch,
    string? Supplier,
    string? ExpiryDate,
    int Qty,
    string ReportedDate,
    string ReportedBy,
    string ManagerStatus,
    string StaffStatus,
    string Notes,
    string ActionRequired,
    DateTimeOffset? CreatedAtUtc = null,
    string? ReportedByName = null,
    string? Unit = null,
    string? Department = null,
    string? Reason = null);

public sealed record ManagerInstructionDto(
    string Id,
    string Title,
    string Product,
    string Detail,
    string Tag,
    string ActionLabel,
    string Tone,
    string Note,
    bool Acknowledged);

public sealed record SopScorecardDto(
    string Department,
    string Symbol,
    string Score,
    string MaxScore,
    string Status,
    int Deductions,
    int Restored,
    string Movement,
    string Zones,
    string KeyFocus);

public sealed record SopFindingDto(
    string Id,
    string Title,
    string Criterion,
    string Department,
    string Zone,
    int Points,
    string ManagerStatus,
    string StaffStatus,
    string AssignedStaff,
    string ActionLabel,
    string? ContainmentAction,
    string? EvidenceNote,
    string? EvidenceSubmittedAt);

public sealed record StaffMemberDto(
    string Id,
    string Name,
    string Username,
    string Role,
    string Zone,
    string Shift,
    string Status,
    string Phone,
    string Email,
    int CompletedTasks);

public sealed record NotificationDto(
    string Id,
    string Title,
    string Detail,
    string Time,
    string Tone,
    string Symbol,
    string CategoryAccent,
    bool Read,
    string? Page);

public sealed record ChatMessageDto(
    long Id,
    string From,
    string SenderUsername,
    string Body,
    string Time);

public sealed record ChatConversationDto(
    string Id,
    string Name,
    string Username,
    string Role,
    string Initials,
    string Snippet,
    bool Online,
    IReadOnlyList<ChatMessageDto> Messages);

public sealed record UserProfileDto(
    string Username,
    string Role,
    string FirstName,
    string MiddleName,
    string LastName,
    string DisplayName,
    string EmployeeId,
    string Facility,
    string FacilityCode,
    string Email,
    string Phone,
    string Address,
    string City,
    string Province,
    string Birth,
    string Nic,
    string Gender,
    string HomeTown,
    string Age,
    string ShiftHours,
    string AssignedZones,
    string JoinedDate,
    string Photo,
    string ThemePreference,
    bool NotificationsEnabled)
{
    public bool IsActive { get; init; }
}

public sealed record WarehouseFullWorkspaceDto(
    WarehouseOverviewDto Overview,
    IReadOnlyList<BranchRequestDto> Requests,
    IReadOnlyList<PickingTaskDto> PickingTasks,
    IReadOnlyList<RelocationTaskDto> RelocationTasks,
    IReadOnlyList<StaffTaskDto> StaffTasks,
    IReadOnlyList<StockAdjustmentDto> Adjustments,
    IReadOnlyList<ExceptionRecordDto> Exceptions,
    IReadOnlyList<ManagerInstructionDto> Instructions,
    IReadOnlyList<SopScorecardDto> SopScorecards,
    IReadOnlyList<SopFindingDto> SopFindings,
    IReadOnlyList<StaffMemberDto> Staff,
    IReadOnlyList<NotificationDto> Notifications,
    IReadOnlyList<ChatConversationDto> Conversations,
    UserProfileDto Profile,
    IReadOnlyList<ReplenishmentRequestDto>? Replenishments = null,
    IReadOnlyList<GoodsReceiptDto>? GoodsReceipts = null,
    IReadOnlyList<InboundPurchaseOrderDto>? InboundPurchaseOrders = null,
    IReadOnlyList<KpiRevisionRequestDto>? KpiRevisionRequests = null,
    IReadOnlyList<SupplyAdjustmentRequestDto>? SupplyAdjustments = null,
    IReadOnlyList<SopChecklistItemDto>? SopChecklist = null,
    IReadOnlyList<WarehouseAssigneeDto>? AssignableStaff = null,
    IReadOnlyList<RegularPurchaseScheduleDto>? RegularPurchases = null,
    IReadOnlyList<ProductExpiryRuleDto>? ExpiryRules = null,
    IReadOnlyList<ExceptionDispositionDto>? ExceptionDispositions = null,
    IReadOnlyList<StockAdjustmentHistoryDto>? AdjustmentHistory = null,
    IReadOnlyList<WarehouseStockEntryDto>? ScanIntakeHistory = null,
    IReadOnlyList<ExceptionDecisionHistoryDto>? ExceptionDecisionHistory = null,
    IReadOnlyList<WarehouseHomePriorityDto>? HomePriorities = null,
    WarehouseHomeSupportingMetricsDto? HomeSupportingMetrics = null,
    IReadOnlyList<WarehouseHomeKpiCardDto>? HomeKpiCards = null,
    IReadOnlyList<WarehouseInventoryOperationDto>? InventoryOperations = null,
    IReadOnlyList<StaffDutyScheduleDto>? StaffDutySchedules = null,
    StaffSummaryCountsDto? StaffCounts = null,
    IReadOnlyList<ApprovedRequestHistoryDto>? ApprovedRequestHistory = null,
    IReadOnlyList<CompletedDispatchHistoryDto>? CompletedDispatchHistory = null);

public sealed record StaffSummaryCountsDto(
    int TotalStaff,
    int WarehouseManagers,
    int WarehouseStaff);

public sealed record ApprovedRequestHistoryDto(
    Guid Id,
    string RequestCode,
    string BranchCode,
    string BranchName,
    string ItemsSummary,
    int TotalUnits,
    string ApprovedBy,
    string ApprovedByName,
    string ApprovedAtLabel,
    DateTimeOffset ApprovedAtUtc);

public sealed record CompletedDispatchHistoryDto(
    Guid Id,
    string TaskCode,
    string RequestCode,
    string PackingSlipId,
    string BranchCode,
    string BranchName,
    string Sku,
    string ProductName,
    int Units,
    string StaffMember,
    string StaffMemberName,
    string ApprovedBy,
    string ApprovedByName,
    string CompletedAtLabel,
    DateTimeOffset CompletedAtUtc);

public sealed record WarehouseHomePriorityDto(
    string Key,
    string Title,
    string Subtitle,
    int Count,
    string TargetPage,
    string TargetSection,
    string? TargetFilter,
    string Tone);

public sealed record WarehouseHomeKpiCardDto(
    string Key,
    string Title,
    int Count,
    string TargetPage,
    string TargetSection,
    string TargetFilter,
    string Tone);

public sealed record WarehouseInventoryOperationDto(
    string Key,
    string Title,
    string Subtitle,
    string TargetPage,
    string TargetSection,
    int Count);

public sealed record WarehouseHomeSupportingMetricsDto(
    int TodayMovementsCount,
    string TodayDateLabel,
    int ActiveChatsCount,
    int UnreadChatMessagesCount,
    int BranchesServedCount,
    string MovementsTarget,
    string QuickChatTarget,
    string BranchesServedTarget);

public sealed record ExceptionDecisionHistoryDto(
    Guid Id,
    string ExceptionCode,
    string IssueCategory,
    string CategoryLabel,
    string Sku,
    string Product,
    int Qty,
    string Unit,
    string Supplier,
    string Location,
    string Reason,
    string ExpiryDate,
    string ReportedBy,
    string ReportedByName,
    string DecidedBy,
    string DecidedByName,
    string DecisionStatus,
    string Notes,
    string DateLabel,
    DateTimeOffset RecordedAtUtc);

public sealed record StockAdjustmentHistoryDto(
    Guid Id,
    string AdjustmentCode,
    string Sku,
    string Product,
    string Location,
    int RecordedQty,
    int CountedQty,
    int Variance,
    string Reason,
    string Date,
    string ReportedBy,
    string ReportedByName,
    string ActionBy,
    string ActionByName,
    string ActionType,
    string Status,
    DateTimeOffset RecordedAtUtc);

public sealed record ProductExpiryRuleDto(
    string Sku,
    int ThresholdDays,
    string UpdatedBy,
    DateTimeOffset UpdatedAtUtc);

public sealed record ExceptionDispositionDto(
    string Id,
    string DispositionType,
    string ExceptionId,
    string Sku,
    string ProductName,
    int Qty,
    decimal OriginalUnitPriceLkr,
    int DiscountPercent,
    decimal DiscountedUnitPriceLkr,
    string TargetOrOrganization,
    string Reason,
    string Notes,
    string ExpiryDate,
    string CreatedAt,
    string Status,
    DateTimeOffset? CreatedAtUtc = null,
    string? MeasureLabel = null);

public sealed record RegularPurchaseScheduleDto(
    string Id,
    string ItemSku,
    string ItemName,
    decimal Quantity,
    string Unit,
    int FrequencyDays,
    string LastDeliveryStatus,
    string LastDeliveryDate,
    string PurchasingOfficer,
    string PurchasingStatus,
    string Notes,
    string UpdatedBy);

public sealed record WarehouseAssigneeDto(string Username, string DisplayName);

public sealed record SupplyAdjustmentRequestDto(
    string Id,
    string Product,
    string Current,
    string Requested,
    string Frequency,
    string EffectiveDate,
    string Reason,
    string RequestedBy,
    string Status);

public sealed record SopChecklistItemDto(
    string Code,
    string Title,
    string Description,
    bool IsChecked,
    string UpdatedBy,
    string UpdatedAt);

public sealed record ReplenishmentRequestDto(
    string Id,
    string Items,
    string Qty,
    string Date,
    string To,
    string Status,
    string Notes);

public sealed record GoodsReceiptDto(
    string Ref,
    string Linked,
    string Supplier,
    string Items,
    string Qty,
    string Date,
    string ReceivedBy,
    string Status);

public sealed record InboundPurchaseOrderLineDto(
    string ProductCode,
    string ProductName,
    string Unit,
    int OrderedQty,
    int ReceivedQty);

public sealed record InboundPurchaseOrderDto(
    Guid Id,
    string Reference,
    string Status,
    string SupplierName,
    string WarehouseName,
    string? ExpectedDeliveryDate,
    string? Notes,
    IReadOnlyList<InboundPurchaseOrderLineDto> Lines);

public sealed record KpiRevisionRequestDto(
    Guid Id,
    string KpiCode,
    string KpiName,
    decimal CurrentTarget,
    decimal RequestedTarget,
    string Reason,
    string RequestedBy,
    string Status,
    string CreatedAt);

public sealed record WarehouseReportDayDto(string Day, int Received, int Dispatched);

public sealed record WarehouseReportCategoryDto(string Label, int Units, int Pct, string Color);

public sealed record WarehouseReportSnapshotDto(string Name, string Period, string Type, string Updated, string Status);

public sealed record WarehouseReportsDto(
    string Period,
    string ReportType,
    string Category,
    int TotalStockUnits,
    decimal InventoryValueLkr,
    int LowStockCount,
    int UrgentLowStockCount,
    int ExpiredUnits,
    int AffectedExpiredBatches,
    decimal BranchFulfillmentPct,
    decimal StockMovementDeltaPct,
    decimal ExceptionExposureLkr,
    IReadOnlyList<WarehouseReportDayDto> MovementSeries,
    IReadOnlyList<WarehouseReportCategoryDto> CategoryBreakdown,
    IReadOnlyList<WarehouseReportSnapshotDto> Snapshots);

public sealed class ApproveBranchRequestInput
{
    [MaxLength(120)]
    public string? AssignedStaff { get; set; }
}

public sealed class RejectBranchRequestInput
{
    [Required, MaxLength(500)]
    public string Reason { get; set; } = string.Empty;
}

public sealed class AdjustBranchRequestQuantityLineInput
{
    [Required, MaxLength(64)]
    public string Sku { get; set; } = string.Empty;

    [Range(1, 1_000_000)]
    public int Quantity { get; set; }
}

public sealed class AdjustBranchRequestQuantityInput
{
    [Required, MinLength(1), MaxLength(50)]
    public List<AdjustBranchRequestQuantityLineInput> Items { get; set; } = new();

    [Required, MaxLength(200)]
    public string Reason { get; set; } = string.Empty;

    [MaxLength(500)]
    public string? Note { get; set; }
}

public sealed class CreatePickingListInput
{
    [MaxLength(120)]
    public string? AssignedStaff { get; set; }
}

public sealed class AssignPickingStaffInput
{
    [Required, MaxLength(120)]
    public string StaffName { get; set; } = string.Empty;
}

public sealed class ConfirmPickedQtyInput
{
    [Range(0, 1_000_000)]
    public int PickedQty { get; set; }

    [MaxLength(128)]
    public string? Barcode { get; set; }
}

public sealed class ReportPickingDiscrepancyInput
{
    [Required, MaxLength(500)]
    public string Note { get; set; } = string.Empty;
}

public sealed class CreateStockAdjustmentInput
{
    [Required, MaxLength(64)]
    public string Sku { get; set; } = string.Empty;

    [Required, MaxLength(200)]
    public string Product { get; set; } = string.Empty;

    [Required, MaxLength(160)]
    public string Location { get; set; } = string.Empty;

    [Range(0, 1_000_000)]
    public int RecordedQty { get; set; }

    [Range(0, 1_000_000)]
    public int CountedQty { get; set; }

    [Required, MaxLength(80)]
    public string Reason { get; set; } = string.Empty;

    [MaxLength(120)]
    public string? ReportedBy { get; set; }
}

public sealed class CreateWarehouseExceptionInput
{
    [Required, MaxLength(64)]
    public string Sku { get; set; } = string.Empty;

    [Required, MaxLength(200)]
    public string Product { get; set; } = string.Empty;

    [Required, MaxLength(64)]
    public string Type { get; set; } = string.Empty;

    [MaxLength(40)]
    public string Source { get; set; } = "Stored stock";

    [MaxLength(24)]
    public string Severity { get; set; } = "Medium";

    [Range(1, 1_000_000)]
    public int Qty { get; set; }

    [MaxLength(64)]
    public string Batch { get; set; } = string.Empty;

    [Required, MaxLength(1000)]
    public string Note { get; set; } = string.Empty;

    [MaxLength(160)]
    public string? Supplier { get; set; }

    [MaxLength(32)]
    public string? ExpiryDate { get; set; }

    [MaxLength(160)]
    public string? Location { get; set; }

    [MaxLength(24)]
    public string? Unit { get; set; }

    [MaxLength(80)]
    public string? Department { get; set; }

    [MaxLength(120)]
    public string? Reason { get; set; }
}

public sealed class ExceptionDecisionInput
{
    [MaxLength(500)]
    public string? Note { get; set; }
}

public sealed class WriteOffExpiredExceptionInput
{
    [Required, MaxLength(64)]
    public string Sku { get; set; } = string.Empty;

    [Range(1, 1_000_000)]
    public int Qty { get; set; }

    [MaxLength(32)]
    public string? ExpiryDate { get; set; }

    [MaxLength(200)]
    public string? Reason { get; set; }

    [MaxLength(64)]
    public string? Source { get; set; }

    [MaxLength(500)]
    public string? Note { get; set; }

    public bool Reject { get; set; }

    public bool DeferRemovalToExceptionsRegister { get; set; }
}

public sealed class ExceptionTextInput
{
    [Required, MaxLength(1000)]
    public string Text { get; set; } = string.Empty;

    [MaxLength(40)]
    public string? Status { get; set; }

    [MaxLength(300)]
    public string? ActionRequired { get; set; }
}

public sealed class CreateStaffTaskInput
{
    [Required, MaxLength(160)]
    public string Title { get; set; } = string.Empty;

    [Required, MaxLength(WarehouseLimits.TaskDetailLength)]
    public string Detail { get; set; } = string.Empty;

    [MaxLength(24)]
    public string Tone { get; set; } = "blue";

    [MaxLength(64)]
    public string? ReferenceCode { get; set; }
}

public sealed class DispatchDecisionInput
{
    [MaxLength(500)]
    public string? Reason { get; set; }
}

public sealed class CreateRelocationTaskInput
{
    [Required, MaxLength(64)]
    public string Sku { get; set; } = string.Empty;

    [Required, MaxLength(80)]
    public string DestLocationCode { get; set; } = string.Empty;

    [Range(1, 1_000_000)]
    public int Qty { get; set; }

    [Required, MaxLength(120)]
    public string AssignedStaff { get; set; } = string.Empty;

    [MaxLength(160)]
    public string? Title { get; set; }

    [MaxLength(24)]
    public string PriorityTone { get; set; } = "blue";
}

public sealed class CreateManagerInstructionInput
{
    [Required, MaxLength(160)]
    public string Title { get; set; } = string.Empty;

    [Required, MaxLength(200)]
    public string Product { get; set; } = string.Empty;

    [Required, MaxLength(WarehouseLimits.InstructionDetailLength)]
    public string Detail { get; set; } = string.Empty;

    [MaxLength(64)]
    public string Tag { get; set; } = "Manager Directive";

    [MaxLength(WarehouseLimits.InstructionActionLength)]
    public string ActionLabel { get; set; } = "Acknowledge";

    [MaxLength(24)]
    public string Tone { get; set; } = "amber";

    [MaxLength(500)]
    public string? Note { get; set; }
}

public sealed class SubmitSopEvidenceInput
{
    [Required, MaxLength(1000)]
    public string EvidenceNote { get; set; } = string.Empty;
}

public sealed class SendChatMessageInput
{
    [Required, MaxLength(2000)]
    public string Body { get; set; } = string.Empty;
}

public sealed class StartChatInput
{
    [Required, MaxLength(120)]
    public string Name { get; set; } = string.Empty;

    [Required, MaxLength(120)]
    public string Username { get; set; } = string.Empty;

    [MaxLength(80)]
    public string Role { get; set; } = "Warehouse Team";
}

public sealed class UpdateUserProfileInput
{
    [MaxLength(80)] public string FirstName { get; set; } = string.Empty;
    [MaxLength(80)] public string MiddleName { get; set; } = string.Empty;
    [MaxLength(80)] public string LastName { get; set; } = string.Empty;
    [MaxLength(120)] public string DisplayName { get; set; } = string.Empty;
    [MaxLength(160)] public string Email { get; set; } = string.Empty;
    [MaxLength(40)] public string Phone { get; set; } = string.Empty;
    [MaxLength(300)] public string Address { get; set; } = string.Empty;
    [MaxLength(80)] public string City { get; set; } = string.Empty;
    [MaxLength(80)] public string Province { get; set; } = string.Empty;
    [MaxLength(32)] public string Birth { get; set; } = string.Empty;
    [MaxLength(32)] public string Nic { get; set; } = string.Empty;
    [MaxLength(24)] public string Gender { get; set; } = string.Empty;
    [MaxLength(80)] public string HomeTown { get; set; } = string.Empty;
    [MaxLength(16)] public string Age { get; set; } = string.Empty;
    [MaxLength(64)] public string JoinedDate { get; set; } = string.Empty;
    public string Photo { get; set; } = string.Empty;
}

public sealed class UpdateWarehousePreferencesInput
{
    [MaxLength(16)] public string? ThemePreference { get; set; }
    public bool? NotificationsEnabled { get; set; }
}

public sealed class CreateReplenishmentRequestInput
{
    [Required, MaxLength(300)]
    public string Items { get; set; } = string.Empty;

    [Required, MaxLength(120)]
    public string Quantities { get; set; } = string.Empty;

    [MaxLength(120)]
    public string PurchasingOfficer { get; set; } = string.Empty;

    [MaxLength(500)]
    public string? Notes { get; set; }
}

public sealed class UpsertRegularPurchaseInput
{
    [Required, MaxLength(64)]
    public string ItemSku { get; set; } = string.Empty;

    [Required, MaxLength(200)]
    public string ItemName { get; set; } = string.Empty;

    [Range(0.01, 1_000_000)]
    public decimal Quantity { get; set; }

    [Required, MaxLength(24)]
    public string Unit { get; set; } = "units";

    [Range(1, 3650)]
    public int FrequencyDays { get; set; } = 7;

    [MaxLength(32)]
    public string LastDeliveryStatus { get; set; } = "Scheduled";

    [MaxLength(32)]
    public string? LastDeliveryDate { get; set; }

    [MaxLength(500)]
    public string? Notes { get; set; }
}

public sealed class ReceiveInboundLineInput
{
    [Required, MaxLength(64)]
    public string Sku { get; set; } = string.Empty;

    [Required, MaxLength(200)]
    public string ProductName { get; set; } = string.Empty;

    [Range(0, 1_000_000)]
    public int OrderedQty { get; set; }

    [Range(1, 1_000_000)]
    public int ReceivedQty { get; set; }

    [MaxLength(64)]
    public string? BatchNumber { get; set; }
}

public sealed class ReceiveInboundGoodsInput
{
    [Required, MaxLength(120)]
    public string LinkedReference { get; set; } = string.Empty;

    [Required, MaxLength(160)]
    public string SupplierName { get; set; } = string.Empty;

    [MaxLength(500)]
    public string? Notes { get; set; }

    [Required, MinLength(1)]
    public List<ReceiveInboundLineInput> Lines { get; set; } = new();
}

public sealed class CreateKpiRevisionRequestInput
{
    [Required, MaxLength(64)]
    public string KpiCode { get; set; } = string.Empty;

    [Required, MaxLength(160)]
    public string KpiName { get; set; } = string.Empty;

    public decimal CurrentTarget { get; set; }
    public decimal RequestedTarget { get; set; }

    [Required, MaxLength(500)]
    public string Reason { get; set; } = string.Empty;
}

public sealed class CreateSupplyAdjustmentInput
{
    [Required, MaxLength(200)]
    public string Product { get; set; } = string.Empty;

    [MaxLength(64)]
    public string CurrentQty { get; set; } = string.Empty;

    [Required, MaxLength(64)]
    public string RequestedQty { get; set; } = string.Empty;

    [MaxLength(40)]
    public string DeliveryFrequency { get; set; } = "Weekly";

    [MaxLength(64)]
    public string EffectiveDate { get; set; } = string.Empty;

    [Required, MaxLength(500)]
    public string Reason { get; set; } = string.Empty;
}

public sealed class UpsertProductExpiryRuleInput
{
    [Range(1, 3650)]
    public int ThresholdDays { get; set; }
}

public sealed class CreateExceptionDispositionInput
{
    [Required, MaxLength(24)]
    public string DispositionType { get; set; } = string.Empty;

    [Required, MaxLength(64)]
    public string ExceptionId { get; set; } = string.Empty;

    [Required, MaxLength(64)]
    public string Sku { get; set; } = string.Empty;

    [Required, MaxLength(200)]
    public string ProductName { get; set; } = string.Empty;

    [Range(1, 1_000_000)]
    public int Qty { get; set; }

    public decimal OriginalUnitPriceLkr { get; set; }

    [Range(0, 100)]
    public int DiscountPercent { get; set; }

    [Required, MaxLength(160)]
    public string TargetOrOrganization { get; set; } = string.Empty;

    [MaxLength(240)]
    public string? Reason { get; set; }

    [MaxLength(500)]
    public string? Notes { get; set; }

    [MaxLength(32)]
    public string? ExpiryDate { get; set; }

    [MaxLength(80)]
    public string? MeasureLabel { get; set; }

    public bool? DeductWarehouseStock { get; set; }
}

public sealed record StaffLiveDutyItemDto(
    string SourcePage,
    string Summary,
    string Status);

public sealed record StaffDutyScheduleDto(
    string StaffId,
    string Username,
    string Name,
    string Role,
    string WorkingHours,
    int WorkDaysPerWeek,
    IReadOnlyList<string> WorkingDays,
    IReadOnlyList<string> AssignedDuties,
    IReadOnlyList<StaffLiveDutyItemDto> LiveDuties,
    string UpdatedBy,
    DateTimeOffset? UpdatedAtUtc,
    int Version);

public sealed class UpdateStaffDutyScheduleInput
{
    [Required, MaxLength(80)]
    public string WorkingHours { get; set; } = "08:00 AM - 05:00 PM";

    [Range(1, 7)]
    public int WorkDaysPerWeek { get; set; } = 5;

    [Required, MinLength(1), MaxLength(7)]
    public List<string> WorkingDays { get; set; } = new();

    [MaxLength(20)]
    public List<string> AssignedDuties { get; set; } = new();
}
