namespace Aurevix.Api.Modules.Warehouse.Domain;

public sealed class WarehouseBranchRequest
{
    public Guid Id { get; set; }
    public string WarehouseCode { get; set; } = WarehouseCodes.Central;
    public string RequestCode { get; set; } = string.Empty;
    public string BranchName { get; set; } = string.Empty;
    public string BranchCode { get; set; } = string.Empty;
    public string RequestedDateLabel { get; set; } = string.Empty;
    public int TotalUnits { get; set; }
    public string Priority { get; set; } = "Standard";
    public string Status { get; set; } = "Pending";
    public string DestinationBay { get; set; } = string.Empty;
    public string? Remarks { get; set; }
    public Guid? BranchEntryGroupId { get; set; }
    public Guid? BranchLocationId { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public int Version { get; set; } = 1;

    public ICollection<WarehouseBranchRequestItem> Items { get; set; } = new List<WarehouseBranchRequestItem>();
}

public sealed class WarehouseBranchRequestItem
{
    public Guid Id { get; set; }
    public Guid BranchRequestId { get; set; }
    public string Sku { get; set; } = string.Empty;
    public string ProductName { get; set; } = string.Empty;
    public int Quantity { get; set; }

    public WarehouseBranchRequest BranchRequest { get; set; } = null!;
}

public sealed class WarehousePickingTask
{
    public Guid Id { get; set; }
    public string WarehouseCode { get; set; } = WarehouseCodes.Central;
    public string TaskCode { get; set; } = string.Empty;
    public string RequestCode { get; set; } = string.Empty;
    public string BranchName { get; set; } = string.Empty;
    public string BranchCode { get; set; } = string.Empty;
    public string Department { get; set; } = string.Empty;
    public string AssignedStaff { get; set; } = string.Empty;
    public string ProductName { get; set; } = string.Empty;
    public string Sku { get; set; } = string.Empty;
    public string Barcode { get; set; } = string.Empty;
    public string BatchNumber { get; set; } = string.Empty;
    public string ExpiryDate { get; set; } = string.Empty;
    public string StorageLocation { get; set; } = string.Empty;
    public string RackShelf { get; set; } = string.Empty;
    public int ApprovedQty { get; set; }
    public int PickedQty { get; set; }
    public int RemainingQty { get; set; }
    public string Status { get; set; } = "Pending";
    public int Progress { get; set; }
    public bool FefoCompliant { get; set; } = true;
    public string? PackingSlipId { get; set; }
    public string? DiscrepancyNote { get; set; }
    public DateTimeOffset UpdatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public int Version { get; set; } = 1;
}

public sealed class WarehouseRelocationTask
{
    public Guid Id { get; set; }
    public string WarehouseCode { get; set; } = WarehouseCodes.Central;
    public string TaskCode { get; set; } = string.Empty;
    public string Sku { get; set; } = string.Empty;
    public string ProductName { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string SourceLocation { get; set; } = string.Empty;
    public string DestLocation { get; set; } = string.Empty;
    public int Quantity { get; set; }
    public string BatchNumber { get; set; } = string.Empty;
    public string Status { get; set; } = "Relocation requested";
    public string PriorityTone { get; set; } = "blue";
    public string AssignedStaff { get; set; } = string.Empty;
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public int Version { get; set; } = 1;
}

public sealed class WarehouseStaffTask
{
    public Guid Id { get; set; }
    public string WarehouseCode { get; set; } = WarehouseCodes.Central;
    public string TaskCode { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Detail { get; set; } = string.Empty;
    public string Status { get; set; } = "Pending";
    public string Tone { get; set; } = "blue";
    public string? ReferenceCode { get; set; }
    public DateTimeOffset UpdatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public int Version { get; set; } = 1;
}

public sealed class WarehouseStockAdjustment
{
    public Guid Id { get; set; }
    public string WarehouseCode { get; set; } = WarehouseCodes.Central;
    public string AdjustmentCode { get; set; } = string.Empty;
    public string Sku { get; set; } = string.Empty;
    public string ProductName { get; set; } = string.Empty;
    public string Location { get; set; } = string.Empty;
    public int RecordedQty { get; set; }
    public int CountedQty { get; set; }
    public int Variance { get; set; }
    public string Reason { get; set; } = "Cycle count discrepancy";
    public string DateLabel { get; set; } = string.Empty;
    public string ReportedBy { get; set; } = string.Empty;
    public string Status { get; set; } = "Pending Review";
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public int Version { get; set; } = 1;
}

public sealed class WarehouseExceptionRecord
{
    public Guid Id { get; set; }
    public string WarehouseCode { get; set; } = WarehouseCodes.Central;
    public string ExceptionCode { get; set; } = string.Empty;
    public string Sku { get; set; } = string.Empty;
    public string ProductName { get; set; } = string.Empty;
    public string Zone { get; set; } = string.Empty;
    public string ExceptionType { get; set; } = string.Empty;
    public string Severity { get; set; } = "Medium";
    public string Source { get; set; } = "Stored stock";
    public string BatchNumber { get; set; } = string.Empty;
    public string? Supplier { get; set; }
    public string? ExpiryDate { get; set; }
    public int Quantity { get; set; }
    public string ReportedDateLabel { get; set; } = string.Empty;
    public string ReportedBy { get; set; } = string.Empty;
    public string ManagerStatus { get; set; } = "Open";
    public string StaffStatus { get; set; } = "Pending Review";
    public string Notes { get; set; } = string.Empty;
    public string ActionRequired { get; set; } = string.Empty;
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public int Version { get; set; } = 1;
}

public sealed class WarehouseManagerInstruction
{
    public Guid Id { get; set; }
    public string WarehouseCode { get; set; } = WarehouseCodes.Central;
    public string InstructionCode { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string ProductName { get; set; } = string.Empty;
    public string Detail { get; set; } = string.Empty;
    public string Tag { get; set; } = string.Empty;
    public string ActionLabel { get; set; } = string.Empty;
    public string Tone { get; set; } = "blue";
    public string Note { get; set; } = string.Empty;
    public bool Acknowledged { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class WarehouseSopScorecard
{
    public Guid Id { get; set; }
    public string WarehouseCode { get; set; } = WarehouseCodes.Central;
    public string Department { get; set; } = string.Empty;
    public string Symbol { get; set; } = "📋";
    public string Score { get; set; } = "20";
    public string MaxScore { get; set; } = "25";
    public string Status { get; set; } = "Compliant";
    public int Deductions { get; set; }
    public int Restored { get; set; }
    public string Movement { get; set; } = "Stable";
    public string Zones { get; set; } = string.Empty;
    public string KeyFocus { get; set; } = string.Empty;
    public int SortOrder { get; set; }
}

public sealed class WarehouseSopFinding
{
    public Guid Id { get; set; }
    public string WarehouseCode { get; set; } = WarehouseCodes.Central;
    public string FindingCode { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Criterion { get; set; } = string.Empty;
    public string Department { get; set; } = string.Empty;
    public string Zone { get; set; } = string.Empty;
    public int Points { get; set; }
    public string ManagerStatus { get; set; } = "Pending Action";
    public string StaffStatus { get; set; } = "Assigned";
    public string AssignedStaff { get; set; } = string.Empty;
    public string ActionLabel { get; set; } = "Fix & submit  →";
    public string? ContainmentAction { get; set; }
    public string? EvidenceNote { get; set; }
    public string? EvidenceSubmittedAt { get; set; }
    public DateTimeOffset UpdatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public int Version { get; set; } = 1;
}

public sealed class WarehouseStaffMemberRecord
{
    public Guid Id { get; set; }
    public string WarehouseCode { get; set; } = WarehouseCodes.Central;
    public string EmployeeCode { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Username { get; set; } = string.Empty;
    public string RoleTitle { get; set; } = string.Empty;
    public string Zone { get; set; } = string.Empty;
    public string Shift { get; set; } = "Day Shift";
    public string Status { get; set; } = "On Duty";
    public string Phone { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public int CompletedTasks { get; set; }
    public int SortOrder { get; set; }
}

public sealed class WarehouseNotificationRecord
{
    public Guid Id { get; set; }
    public string WarehouseCode { get; set; } = WarehouseCodes.Central;
    public string TargetRole { get; set; } = "All";
    public string Title { get; set; } = string.Empty;
    public string Detail { get; set; } = string.Empty;
    public string TimeLabel { get; set; } = "Just now";
    public string Tone { get; set; } = "blue";
    public string Symbol { get; set; } = "◈";
    public string CategoryAccent { get; set; } = "#2563eb";
    public string? TargetPage { get; set; }
    public bool IsRead { get; set; }
    public bool IsDismissed { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class WarehouseChatConversation
{
    public Guid Id { get; set; }
    public string WarehouseCode { get; set; } = WarehouseCodes.Central;
    public string Slug { get; set; } = string.Empty;
    public string ParticipantAUsername { get; set; } = string.Empty;
    public string ParticipantBUsername { get; set; } = string.Empty;
    public string ParticipantBName { get; set; } = string.Empty;
    public string ParticipantBRole { get; set; } = string.Empty;
    public string Initials { get; set; } = string.Empty;
    public string LastSnippet { get; set; } = string.Empty;
    public DateTimeOffset UpdatedAtUtc { get; set; } = DateTimeOffset.UtcNow;

    public ICollection<WarehouseChatMessage> Messages { get; set; } = new List<WarehouseChatMessage>();
}

public sealed class WarehouseChatMessage
{
    public Guid Id { get; set; }
    public Guid ConversationId { get; set; }
    public string SenderUsername { get; set; } = string.Empty;
    public string Body { get; set; } = string.Empty;
    public DateTimeOffset SentAtUtc { get; set; } = DateTimeOffset.UtcNow;

    public WarehouseChatConversation Conversation { get; set; } = null!;
}

public sealed class WarehouseUserProfile
{
    public Guid Id { get; set; }
    public string Username { get; set; } = string.Empty;
    public string Role { get; set; } = string.Empty;
    public string FirstName { get; set; } = string.Empty;
    public string MiddleName { get; set; } = string.Empty;
    public string LastName { get; set; } = string.Empty;
    public string DisplayName { get; set; } = string.Empty;
    public string EmployeeId { get; set; } = string.Empty;
    public string Facility { get; set; } = "Central Warehouse";
    public string FacilityCode { get; set; } = WarehouseCodes.Central;
    public string Email { get; set; } = string.Empty;
    public string Phone { get; set; } = string.Empty;
    public string Address { get; set; } = string.Empty;
    public string City { get; set; } = "Colombo";
    public string Province { get; set; } = "Western province";
    public string BirthDate { get; set; } = string.Empty;
    public string Nic { get; set; } = string.Empty;
    public string Gender { get; set; } = string.Empty;
    public string HomeTown { get; set; } = string.Empty;
    public string Age { get; set; } = string.Empty;
    public string ShiftHours { get; set; } = "07:00 – 16:00";
    public string AssignedZones { get; set; } = "Zones A–J";
    public string JoinedDate { get; set; } = string.Empty;
    public string PhotoDataUrl { get; set; } = string.Empty;
    public string ThemePreference { get; set; } = "light";
    public bool NotificationsEnabled { get; set; } = true;
    public DateTimeOffset UpdatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class WarehouseReplenishmentRequest
{
    public Guid Id { get; set; }
    public string WarehouseCode { get; set; } = WarehouseCodes.Central;
    public string ReplenishmentCode { get; set; } = string.Empty;
    public string ItemsSummary { get; set; } = string.Empty;
    public string QuantitiesSummary { get; set; } = string.Empty;
    public string DateLabel { get; set; } = string.Empty;
    public string PurchasingOfficer { get; set; } = string.Empty;
    public string Status { get; set; } = "Pending";
    public string Notes { get; set; } = string.Empty;
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class WarehouseGoodsReceipt
{
    public Guid Id { get; set; }
    public string WarehouseCode { get; set; } = WarehouseCodes.Central;
    public string ReceiptCode { get; set; } = string.Empty;
    public Guid? PurchaseOrderId { get; set; }
    public string LinkedReference { get; set; } = string.Empty;
    public string SupplierName { get; set; } = string.Empty;
    public string ItemsSummary { get; set; } = string.Empty;
    public string QuantitiesSummary { get; set; } = string.Empty;
    public int TotalReceivedQty { get; set; }
    public string ReceivedDateLabel { get; set; } = string.Empty;
    public string ReceivedBy { get; set; } = string.Empty;
    public string Status { get; set; } = "Received";
    public DateTimeOffset ReceivedAtUtc { get; set; } = DateTimeOffset.UtcNow;

    public ICollection<WarehouseGoodsReceiptLine> Lines { get; set; } = new List<WarehouseGoodsReceiptLine>();
}

public sealed class WarehouseGoodsReceiptLine
{
    public Guid Id { get; set; }
    public Guid GoodsReceiptId { get; set; }
    public string Sku { get; set; } = string.Empty;
    public string ProductName { get; set; } = string.Empty;
    public int OrderedQty { get; set; }
    public int ReceivedQty { get; set; }

    public WarehouseGoodsReceipt GoodsReceipt { get; set; } = null!;
}

public sealed class WarehouseKpiRevisionRequest
{
    public Guid Id { get; set; }
    public string WarehouseCode { get; set; } = WarehouseCodes.Central;
    public string KpiCode { get; set; } = string.Empty;
    public string KpiName { get; set; } = string.Empty;
    public decimal CurrentTarget { get; set; }
    public decimal RequestedTarget { get; set; }
    public string Reason { get; set; } = string.Empty;
    public string RequestedBy { get; set; } = string.Empty;
    public string Status { get; set; } = "Pending Audit";
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class WarehouseSupplyAdjustmentRequest
{
    public Guid Id { get; set; }
    public string WarehouseCode { get; set; } = WarehouseCodes.Central;
    public string RequestCode { get; set; } = string.Empty;
    public string ProductSummary { get; set; } = string.Empty;
    public string CurrentQtyLabel { get; set; } = string.Empty;
    public string RequestedQtyLabel { get; set; } = string.Empty;
    public string DeliveryFrequency { get; set; } = "Weekly";
    public string EffectiveDate { get; set; } = string.Empty;
    public string Reason { get; set; } = string.Empty;
    public string RequestedBy { get; set; } = string.Empty;
    public string Status { get; set; } = "Pending Review";
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class WarehouseSopChecklistItem
{
    public Guid Id { get; set; }
    public string WarehouseCode { get; set; } = WarehouseCodes.Central;
    public string Code { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public bool IsChecked { get; set; } = true;
    public string UpdatedBy { get; set; } = string.Empty;
    public int SortOrder { get; set; }
    public DateTimeOffset UpdatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}
