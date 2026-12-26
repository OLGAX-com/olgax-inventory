using Aurevix.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse.Domain;

public sealed class WarehouseBranchRequest
{
    public Guid Id { get; set; }
    public string WarehouseCode { get; set; } = "WH_001";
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
    public string WarehouseCode { get; set; } = "WH_001";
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
    public string WarehouseCode { get; set; } = "WH_001";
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
    public string WarehouseCode { get; set; } = "WH_001";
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
    public string WarehouseCode { get; set; } = "WH_001";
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
    public string WarehouseCode { get; set; } = "WH_001";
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
    public string WarehouseCode { get; set; } = "WH_001";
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
    public string WarehouseCode { get; set; } = "WH_001";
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
    public string WarehouseCode { get; set; } = "WH_001";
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
    public string WarehouseCode { get; set; } = "WH_001";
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
    public string WarehouseCode { get; set; } = "WH_001";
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
    public string WarehouseCode { get; set; } = "WH_001";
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
    public string FacilityCode { get; set; } = "WH_001";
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
    public string WarehouseCode { get; set; } = "WH_001";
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
    public string WarehouseCode { get; set; } = "WH_001";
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
    public string WarehouseCode { get; set; } = "WH_001";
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
    public string WarehouseCode { get; set; } = "WH_001";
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
    public string WarehouseCode { get; set; } = "WH_001";
    public string Code { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public bool IsChecked { get; set; } = true;
    public string UpdatedBy { get; set; } = string.Empty;
    public int SortOrder { get; set; }
    public DateTimeOffset UpdatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class WarehouseRegularPurchaseSchedule
{
    public Guid Id { get; set; }
    public string WarehouseCode { get; set; } = "WH_001";
    public string ScheduleCode { get; set; } = string.Empty;
    public string ItemSku { get; set; } = string.Empty;
    public string ItemName { get; set; } = string.Empty;
    public decimal Quantity { get; set; }
    public string Unit { get; set; } = "units";
    public int FrequencyDays { get; set; } = 7;
    public string LastDeliveryStatus { get; set; } = "Scheduled";
    public string LastDeliveryDate { get; set; } = string.Empty;
    public string PurchasingOfficer { get; set; } = string.Empty;
    public string PurchasingStatus { get; set; } = "Sent to Purchasing";
    public string Notes { get; set; } = string.Empty;
    public string UpdatedBy { get; set; } = string.Empty;
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset UpdatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

internal static class WarehouseRegularPurchaseSchema
{
    private sealed record DefaultRegularPurchaseSeed(
        string ScheduleCode,
        string ItemSku,
        string ItemName,
        decimal Quantity,
        string Unit,
        int FrequencyDays,
        string LastDeliveryStatus,
        string LastDeliveryDate,
        string PurchasingStatus,
        string Notes);

    private static readonly IReadOnlyList<DefaultRegularPurchaseSeed> DefaultSchedules =
    [
        new("REG-101", "SKU-YGT", "Kotmale Set Yoghurt 80ml (8-pack)", 80m, "packs", 2, "Arrived", "2026-12-23", "Approved", "Chilled dairy shelf replenishment every 2 days."),
        new("REG-102", "SKU-KLK", "Highland Kalkiri Flavoured Milk 180ml", 120m, "units", 3, "Pending Delivery", "2026-12-22", "In Progress", "High-demand kalkiri allocation for beverage and chilled bay."),
        new("REG-103", "SKU-WTL", "Ceylon Classic Watalappan 500g", 45m, "units", 5, "Arrived", "2026-12-21", "Approved", "Chilled Sri Lankan dessert tub schedule."),
        new("REG-104", "SKU-CAR", "Fresh Organic Carrots 1kg", 90m, "kg", 2, "Arrived", "2026-12-23", "Approved", "Upcountry fresh produce morning crate dispatch."),
        new("REG-105", "SKU-TOM", "Upcountry Red Tomatoes 1kg", 85m, "kg", 2, "Pending Delivery", "2026-12-22", "In Progress", "Frequent fresh vegetable intake for Zone A bins."),
        new("REG-106", "SKU-APP", "Crisp Royal Gala Apples (Box 5kg)", 35m, "boxes", 4, "Arrived", "2026-12-21", "Approved", "Cold-chain fresh fruit allocation for Zone A."),
        new("REG-107", "SKU-M01", "Rich Life Fresh Milk 1L", 120m, "L", 3, "Pending Delivery", "2026-12-22", "In Progress", "Chilled morning van delivery to Zone D."),
        new("REG-108", "SKU-BTR", "Highland Salted Butter 200g", 60m, "packs", 7, "Arrived", "2026-12-19", "Approved", "Weekly chilled butter stock cycle."),
        new("REG-109", "SKU-EGG", "Fresh Farm Brown Eggs (10-pack)", 110m, "packs", 3, "Delayed", "2026-12-21", "Sent to Purchasing", "Supplier farm transport delayed — prioritize morning drop."),
        new("REG-110", "SKU-R25", "Keeri Samba Rice 5kg", 150m, "kg", 7, "Arrived", "2026-12-18", "Approved", "Weekly central grain allocation."),
        new("REG-111", "SKU-SUG", "White Sugar 1kg Pack", 100m, "kg", 14, "Not Arrived", "2026-12-20", "Sent to Purchasing", "Previous batch missed scheduled slot — follow up with Purchasing."),
        new("REG-112", "SKU-FLR", "Prima Superior Wheat Flour 1kg", 140m, "kg", 10, "Arrived", "2026-12-17", "Approved", "Dry staple & bakery flour replenishment."),
        new("REG-113", "SKU-OIL", "Fortune Cooking Oil 1L Bottle", 95m, "bottles", 14, "Scheduled", "", "Sent to Purchasing", "Bi-weekly edible oil pallet order."),
        new("REG-114", "SKU-DHL", "Red Split Dhal (Mysore) 1kg", 125m, "kg", 10, "Arrived", "2026-12-18", "Approved", "High-turnover dry pulses replenishment."),
        new("REG-115", "SKU-CHK", "Freezer Fresh Whole Chicken 1kg", 75m, "kg", 3, "Arrived", "2026-12-22", "Approved", "Chilled poultry cold-truck intake for Zone B."),
        new("REG-116", "SKU-PRW", "Fresh Jumbo Prawns 500g", 40m, "packs", 4, "Pending Delivery", "2026-12-21", "In Progress", "Coastal seafood supplier lot for Zone B."),
        new("REG-117", "SKU-FSH", "Ocean Fresh Sailfish Slices 500g", 55m, "kg", 5, "Arrived", "2026-12-20", "Approved", "Blast-frozen fish fillet replenishment."),
        new("REG-118", "SKU-ICE", "Elephant House Vanilla Ice Cream 1L", 50m, "units", 7, "Scheduled", "", "Sent to Purchasing", "Weekly frozen dessert freezer bay fill."),
        new("REG-119", "SKU-BRD", "Whole Wheat Sandwich Bread 450g", 130m, "units", 2, "Arrived", "2026-12-23", "Approved", "Every-2-day bakery loaf intake for Zone F."),
        new("REG-120", "SKU-TEA", "Zesta Premium BOPF Tea 200g", 70m, "packs", 14, "Arrived", "2026-12-16", "Approved", "Bi-weekly Ceylon tea beverage restock.")
    ];

    public static async Task EnsureTableAsync(ApplicationDbContext db, CancellationToken ct)
    {
        if (!db.Database.IsNpgsql()) return;
        await db.Database.ExecuteSqlRawAsync("""
            CREATE TABLE IF NOT EXISTS "WarehouseRegularPurchaseSchedules" (
                "Id" uuid NOT NULL,
                "WarehouseCode" character varying(32) NOT NULL,
                "ScheduleCode" character varying(32) NOT NULL,
                "ItemSku" character varying(64) NOT NULL,
                "ItemName" character varying(200) NOT NULL,
                "Quantity" numeric(18,2) NOT NULL,
                "Unit" character varying(24) NOT NULL,
                "FrequencyDays" integer NOT NULL,
                "LastDeliveryStatus" character varying(32) NOT NULL,
                "LastDeliveryDate" character varying(32) NOT NULL,
                "PurchasingOfficer" character varying(120) NOT NULL,
                "PurchasingStatus" character varying(32) NOT NULL,
                "Notes" character varying(500) NOT NULL,
                "UpdatedBy" character varying(120) NOT NULL,
                "CreatedAtUtc" timestamp with time zone NOT NULL,
                "UpdatedAtUtc" timestamp with time zone NOT NULL,
                CONSTRAINT "PK_WarehouseRegularPurchaseSchedules" PRIMARY KEY ("Id")
            );
            CREATE UNIQUE INDEX IF NOT EXISTS "IX_WarehouseRegularPurchaseSchedules_WarehouseCode_ScheduleCode"
            ON "WarehouseRegularPurchaseSchedules" ("WarehouseCode", "ScheduleCode");
            """, ct);
    }

    public static async Task EnsureDefaultSchedulesAsync(
        ApplicationDbContext db,
        string warehouseCode,
        string actor,
        CancellationToken ct)
    {
        await EnsureTableAsync(db, ct);

        // Seed the 20 baseline regular purchase products once after real warehouse SKUs exist
        // so manual rows added earlier still keep the baseline set, and deletions stay deleted.
        var hasCatalogStock = await db.WarehouseStockItems
            .AnyAsync(i => i.WarehouseCode == warehouseCode && i.Sku == "SKU-YGT", ct);
        if (!hasCatalogStock)
            return;

        if (await db.WarehouseAuditLogs.AnyAsync(l => l.WarehouseCode == warehouseCode && l.Reference == "REG-SEED", ct))
            return;

        var existingSkus = (await db.WarehouseRegularPurchaseSchedules
            .AsNoTracking()
            .Where(r => r.WarehouseCode == warehouseCode)
            .Select(r => new { r.ScheduleCode, r.ItemSku })
            .ToListAsync(ct));
        var existingCodes = existingSkus.Select(x => x.ScheduleCode).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var existingItemSkus = existingSkus.Select(x => x.ItemSku).ToHashSet(StringComparer.OrdinalIgnoreCase);

        var now = DateTimeOffset.UtcNow;
        var officer = "Sakith Wijesinghe";
        var entities = DefaultSchedules
            .Where(seed => !existingCodes.Contains(seed.ScheduleCode) && !existingItemSkus.Contains(seed.ItemSku))
            .Select((seed, idx) => new WarehouseRegularPurchaseSchedule
            {
                Id = Guid.NewGuid(),
                WarehouseCode = warehouseCode,
                ScheduleCode = seed.ScheduleCode,
                ItemSku = seed.ItemSku,
                ItemName = seed.ItemName,
                Quantity = seed.Quantity,
                Unit = seed.Unit,
                FrequencyDays = seed.FrequencyDays,
                LastDeliveryStatus = seed.LastDeliveryStatus,
                LastDeliveryDate = seed.LastDeliveryDate,
                PurchasingOfficer = officer,
                PurchasingStatus = seed.PurchasingStatus,
                Notes = seed.Notes,
                UpdatedBy = actor,
                CreatedAtUtc = now.AddMinutes(-(DefaultSchedules.Count - idx)),
                UpdatedAtUtc = now.AddMinutes(-(DefaultSchedules.Count - idx))
            }).ToList();

        if (entities.Count > 0)
            db.WarehouseRegularPurchaseSchedules.AddRange(entities);
        db.WarehouseAuditLogs.Add(new Domain.WarehouseAuditLog
        {
            Id = Guid.NewGuid(),
            WarehouseCode = warehouseCode,
            Type = "regular-purchase",
            Reference = "REG-SEED",
            Detail = $"Initialized {entities.Count} baseline regular purchasing schedules.",
            Actor = actor,
            Location = warehouseCode,
            CreatedAtUtc = now
        });

        await db.SaveChangesAsync(ct);
    }
}

public sealed class WarehouseProductExpiryRule
{
    public Guid Id { get; set; }
    public string WarehouseCode { get; set; } = "WH_001";
    public string Sku { get; set; } = string.Empty;
    public int ThresholdDays { get; set; } = 30;
    public string UpdatedBy { get; set; } = string.Empty;
    public DateTimeOffset UpdatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class WarehouseExceptionDisposition
{
    public Guid Id { get; set; }
    public string WarehouseCode { get; set; } = "WH_001";
    public string DispositionCode { get; set; } = string.Empty;
    public string DispositionType { get; set; } = "QuickDeal";
    public string ExceptionId { get; set; } = string.Empty;
    public string Sku { get; set; } = string.Empty;
    public string ProductName { get; set; } = string.Empty;
    public int Quantity { get; set; }
    public decimal OriginalUnitPriceLkr { get; set; }
    public int DiscountPercent { get; set; }
    public decimal DiscountedUnitPriceLkr { get; set; }
    public string TargetOrOrganization { get; set; } = string.Empty;
    public string Reason { get; set; } = string.Empty;
    public string Notes { get; set; } = string.Empty;
    public string ExpiryDate { get; set; } = string.Empty;
    public string DateLabel { get; set; } = string.Empty;
    public string Status { get; set; } = string.Empty;
    public string MeasureLabel { get; set; } = string.Empty;
    public string CreatedBy { get; set; } = string.Empty;
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class WarehouseExceptionDisposal
{
    public Guid Id { get; set; }
    public string WarehouseCode { get; set; } = "WH_001";
    public string DisposalCode { get; set; } = string.Empty;
    public string ExceptionId { get; set; } = string.Empty;
    public string Sku { get; set; } = string.Empty;
    public string ProductName { get; set; } = string.Empty;
    public int Quantity { get; set; }
    public string DisposalMethod { get; set; } = string.Empty;
    public string Reason { get; set; } = string.Empty;
    public string Notes { get; set; } = string.Empty;
    public string ExpiryDate { get; set; } = string.Empty;
    public string DateLabel { get; set; } = string.Empty;
    public string Status { get; set; } = "Disposed";
    public string MeasureLabel { get; set; } = string.Empty;
    public string CreatedBy { get; set; } = string.Empty;
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

internal static class WarehouseExpiryMonitoringSchema
{
    public static async Task EnsureTablesAsync(ApplicationDbContext db, CancellationToken ct)
    {
        if (!db.Database.IsNpgsql()) return;

        await db.Database.ExecuteSqlRawAsync("""
            CREATE TABLE IF NOT EXISTS "WarehouseProductExpiryRules" (
                "Id" uuid NOT NULL,
                "WarehouseCode" character varying(32) NOT NULL,
                "Sku" character varying(64) NOT NULL,
                "ThresholdDays" integer NOT NULL,
                "UpdatedBy" character varying(120) NOT NULL,
                "UpdatedAtUtc" timestamp with time zone NOT NULL,
                CONSTRAINT "PK_WarehouseProductExpiryRules" PRIMARY KEY ("Id")
            );
            CREATE UNIQUE INDEX IF NOT EXISTS "IX_WarehouseProductExpiryRules_WarehouseCode_Sku"
            ON "WarehouseProductExpiryRules" ("WarehouseCode", "Sku");

            CREATE TABLE IF NOT EXISTS "WarehouseExceptionDispositions" (
                "Id" uuid NOT NULL,
                "WarehouseCode" character varying(32) NOT NULL,
                "DispositionCode" character varying(32) NOT NULL,
                "DispositionType" character varying(24) NOT NULL,
                "ExceptionId" character varying(64) NOT NULL,
                "Sku" character varying(64) NOT NULL,
                "ProductName" character varying(200) NOT NULL,
                "Quantity" integer NOT NULL,
                "OriginalUnitPriceLkr" numeric(18,2) NOT NULL,
                "DiscountPercent" integer NOT NULL,
                "DiscountedUnitPriceLkr" numeric(18,2) NOT NULL,
                "TargetOrOrganization" character varying(160) NOT NULL,
                "Reason" character varying(240) NOT NULL,
                "Notes" character varying(500) NOT NULL,
                "ExpiryDate" character varying(32) NOT NULL,
                "DateLabel" character varying(32) NOT NULL,
                "Status" character varying(48) NOT NULL,
                "MeasureLabel" character varying(80) NOT NULL DEFAULT '',
                "CreatedBy" character varying(120) NOT NULL,
                "CreatedAtUtc" timestamp with time zone NOT NULL,
                CONSTRAINT "PK_WarehouseExceptionDispositions" PRIMARY KEY ("Id")
            );
            ALTER TABLE "WarehouseExceptionDispositions" ADD COLUMN IF NOT EXISTS "MeasureLabel" character varying(80) NOT NULL DEFAULT '';
            CREATE UNIQUE INDEX IF NOT EXISTS "IX_WarehouseExceptionDispositions_WarehouseCode_DispositionCode"
            ON "WarehouseExceptionDispositions" ("WarehouseCode", "DispositionCode");

            CREATE TABLE IF NOT EXISTS "WarehouseExceptionDisposals" (
                "Id" uuid NOT NULL,
                "WarehouseCode" character varying(32) NOT NULL,
                "DisposalCode" character varying(32) NOT NULL,
                "ExceptionId" character varying(64) NOT NULL,
                "Sku" character varying(64) NOT NULL,
                "ProductName" character varying(200) NOT NULL,
                "Quantity" integer NOT NULL,
                "DisposalMethod" character varying(160) NOT NULL,
                "Reason" character varying(240) NOT NULL,
                "Notes" character varying(500) NOT NULL,
                "ExpiryDate" character varying(32) NOT NULL,
                "DateLabel" character varying(32) NOT NULL,
                "Status" character varying(48) NOT NULL,
                "MeasureLabel" character varying(80) NOT NULL DEFAULT '',
                "CreatedBy" character varying(120) NOT NULL,
                "CreatedAtUtc" timestamp with time zone NOT NULL,
                CONSTRAINT "PK_WarehouseExceptionDisposals" PRIMARY KEY ("Id")
            );
            ALTER TABLE "WarehouseExceptionDisposals" ADD COLUMN IF NOT EXISTS "MeasureLabel" character varying(80) NOT NULL DEFAULT '';
            CREATE UNIQUE INDEX IF NOT EXISTS "IX_WarehouseExceptionDisposals_WarehouseCode_DisposalCode"
            ON "WarehouseExceptionDisposals" ("WarehouseCode", "DisposalCode");
            """, ct);
    }
}

public sealed class WarehouseStockEntryRecord
{
    public Guid Id { get; set; }
    public string WarehouseCode { get; set; } = "WH_001";
    public string Sku { get; set; } = string.Empty;
    public string Barcode { get; set; } = string.Empty;
    public string ProductName { get; set; } = string.Empty;
    public string EntryType { get; set; } = "Scan Add";
    public int AddedQty { get; set; }
    public int StockBefore { get; set; }
    public int StockAfter { get; set; }
    public decimal UnitPriceLkr { get; set; }
    public decimal TotalPriceLkr { get; set; }
    public string ExpiryDate { get; set; } = string.Empty;
    public string ZoneCode { get; set; } = string.Empty;
    public string LocationSummary { get; set; } = string.Empty;
    public string Actor { get; set; } = string.Empty;
    public string Notes { get; set; } = string.Empty;
    public string BrandName { get; set; } = string.Empty;
    public string Manufacturer { get; set; } = string.Empty;
    public string NetWeight { get; set; } = string.Empty;
    public string Variant { get; set; } = string.Empty;
    public string CountryOfRegistration { get; set; } = string.Empty;
    public string Department { get; set; } = string.Empty;
    public string BatchNumber { get; set; } = string.Empty;
    public DateTimeOffset RecordedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

internal static class WarehouseStockEntrySchema
{
    public static Task EnsureTableAsync(ApplicationDbContext db, CancellationToken ct) =>
        db.Database.ExecuteSqlRawAsync("""
            CREATE TABLE IF NOT EXISTS "WarehouseStockEntries" (
                "Id" uuid NOT NULL,
                "WarehouseCode" character varying(32) NOT NULL,
                "Sku" character varying(64) NOT NULL,
                "Barcode" character varying(64) NOT NULL,
                "ProductName" character varying(200) NOT NULL,
                "EntryType" character varying(32) NOT NULL,
                "AddedQty" integer NOT NULL,
                "StockBefore" integer NOT NULL,
                "StockAfter" integer NOT NULL,
                "UnitPriceLkr" numeric(18,2) NOT NULL,
                "TotalPriceLkr" numeric(18,2) NOT NULL,
                "ExpiryDate" character varying(32) NOT NULL,
                "ZoneCode" character varying(32) NOT NULL,
                "LocationSummary" character varying(160) NOT NULL,
                "Actor" character varying(120) NOT NULL,
                "Notes" character varying(500) NOT NULL,
                "BrandName" character varying(120) NOT NULL DEFAULT '',
                "Manufacturer" character varying(160) NOT NULL DEFAULT '',
                "NetWeight" character varying(64) NOT NULL DEFAULT '',
                "Variant" character varying(120) NOT NULL DEFAULT '',
                "CountryOfRegistration" character varying(120) NOT NULL DEFAULT '',
                "Department" character varying(120) NOT NULL DEFAULT '',
                "BatchNumber" character varying(64) NOT NULL DEFAULT '',
                "RecordedAtUtc" timestamp with time zone NOT NULL,
                CONSTRAINT "PK_WarehouseStockEntries" PRIMARY KEY ("Id")
            );
            ALTER TABLE "WarehouseStockEntries" ADD COLUMN IF NOT EXISTS "BrandName" character varying(120) NOT NULL DEFAULT '';
            ALTER TABLE "WarehouseStockEntries" ADD COLUMN IF NOT EXISTS "Manufacturer" character varying(160) NOT NULL DEFAULT '';
            ALTER TABLE "WarehouseStockEntries" ADD COLUMN IF NOT EXISTS "NetWeight" character varying(64) NOT NULL DEFAULT '';
            ALTER TABLE "WarehouseStockEntries" ADD COLUMN IF NOT EXISTS "Variant" character varying(120) NOT NULL DEFAULT '';
            ALTER TABLE "WarehouseStockEntries" ADD COLUMN IF NOT EXISTS "CountryOfRegistration" character varying(120) NOT NULL DEFAULT '';
            ALTER TABLE "WarehouseStockEntries" ADD COLUMN IF NOT EXISTS "Department" character varying(120) NOT NULL DEFAULT '';
            ALTER TABLE "WarehouseStockEntries" ADD COLUMN IF NOT EXISTS "BatchNumber" character varying(64) NOT NULL DEFAULT '';
            CREATE INDEX IF NOT EXISTS "IX_WarehouseStockEntries_WarehouseCode_Sku"
            ON "WarehouseStockEntries" ("WarehouseCode", "Sku");
            """, ct);
}

public sealed class WarehouseAdjustmentHistoryRecord
{
    public Guid Id { get; set; }
    public string WarehouseCode { get; set; } = "WH_001";
    public string AdjustmentCode { get; set; } = string.Empty;
    public string Sku { get; set; } = string.Empty;
    public string ProductName { get; set; } = string.Empty;
    public string Location { get; set; } = string.Empty;
    public int RecordedQty { get; set; }
    public int CountedQty { get; set; }
    public int Variance { get; set; }
    public string Reason { get; set; } = string.Empty;
    public string DateLabel { get; set; } = string.Empty;
    public string ReportedBy { get; set; } = string.Empty;
    public string ActionBy { get; set; } = string.Empty;
    public string ActionType { get; set; } = "Submitted";
    public string Status { get; set; } = "Pending Review";
    public DateTimeOffset RecordedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

internal static class WarehouseAdjustmentHistorySchema
{
    public static Task EnsureTableAsync(ApplicationDbContext db, CancellationToken ct) =>
        db.Database.ExecuteSqlRawAsync("""
            CREATE TABLE IF NOT EXISTS "WarehouseAdjustmentHistories" (
                "Id" uuid NOT NULL,
                "WarehouseCode" character varying(32) NOT NULL,
                "AdjustmentCode" character varying(32) NOT NULL,
                "Sku" character varying(64) NOT NULL,
                "ProductName" character varying(200) NOT NULL,
                "Location" character varying(160) NOT NULL,
                "RecordedQty" integer NOT NULL,
                "CountedQty" integer NOT NULL,
                "Variance" integer NOT NULL,
                "Reason" character varying(300) NOT NULL,
                "DateLabel" character varying(48) NOT NULL,
                "ReportedBy" character varying(120) NOT NULL,
                "ActionBy" character varying(120) NOT NULL,
                "ActionType" character varying(32) NOT NULL,
                "Status" character varying(32) NOT NULL,
                "RecordedAtUtc" timestamp with time zone NOT NULL,
                CONSTRAINT "PK_WarehouseAdjustmentHistories" PRIMARY KEY ("Id")
            );
            CREATE INDEX IF NOT EXISTS "IX_WarehouseAdjustmentHistories_WarehouseCode_RecordedAtUtc"
            ON "WarehouseAdjustmentHistories" ("WarehouseCode", "RecordedAtUtc");
            """, ct);
}

public sealed class WarehouseAuditCodeRecord
{
    public Guid Id { get; set; }
    public string WarehouseCode { get; set; } = "WH_001";
    public string EventCode { get; set; } = string.Empty;
}

internal static class WarehouseAuditCodeSchema
{
    public static Task EnsureTableAsync(ApplicationDbContext db, CancellationToken ct) =>
        db.Database.ExecuteSqlRawAsync("""
            CREATE TABLE IF NOT EXISTS "WarehouseAuditCodes" (
                "Id" uuid NOT NULL,
                "WarehouseCode" character varying(32) NOT NULL,
                "EventCode" character varying(32) NOT NULL,
                CONSTRAINT "PK_WarehouseAuditCodes" PRIMARY KEY ("Id")
            );
            CREATE INDEX IF NOT EXISTS "IX_WarehouseAuditCodes_WarehouseCode"
            ON "WarehouseAuditCodes" ("WarehouseCode");
            """, ct);
}

/// <summary>
/// Permanent audit trail of manager Approve/Reject decisions for damaged and expired product reports.
/// Preserved independently so disposition archival does not erase initial review history.
/// </summary>
public sealed class WarehouseExceptionDecisionHistoryRecord
{
    public Guid Id { get; set; }
    public string WarehouseCode { get; set; } = "WH_001";
    public string ExceptionCode { get; set; } = string.Empty;
    public string IssueCategory { get; set; } = "Damaged";
    public string CategoryLabel { get; set; } = string.Empty;
    public string Sku { get; set; } = string.Empty;
    public string ProductName { get; set; } = string.Empty;
    public int AffectedQty { get; set; }
    public string Unit { get; set; } = "units";
    public string Supplier { get; set; } = string.Empty;
    public string Location { get; set; } = string.Empty;
    public string Reason { get; set; } = string.Empty;
    public string ExpiryDate { get; set; } = string.Empty;
    public string ReportedBy { get; set; } = string.Empty;
    public string DecidedBy { get; set; } = string.Empty;
    public string DecisionStatus { get; set; } = "Approved";
    public string Notes { get; set; } = string.Empty;
    public string DateLabel { get; set; } = string.Empty;
    public DateTimeOffset RecordedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

internal static class WarehouseExceptionDecisionHistorySchema
{
    public static Task EnsureTableAsync(ApplicationDbContext db, CancellationToken ct) =>
        db.Database.ExecuteSqlRawAsync("""
            CREATE TABLE IF NOT EXISTS "WarehouseExceptionDecisionHistories" (
                "Id" uuid NOT NULL,
                "WarehouseCode" character varying(32) NOT NULL,
                "ExceptionCode" character varying(64) NOT NULL,
                "IssueCategory" character varying(24) NOT NULL,
                "CategoryLabel" character varying(64) NOT NULL,
                "Sku" character varying(64) NOT NULL,
                "ProductName" character varying(200) NOT NULL,
                "AffectedQty" integer NOT NULL,
                "Unit" character varying(32) NOT NULL,
                "Supplier" character varying(160) NOT NULL,
                "Location" character varying(160) NOT NULL,
                "Reason" character varying(300) NOT NULL,
                "ExpiryDate" character varying(32) NOT NULL,
                "ReportedBy" character varying(120) NOT NULL,
                "DecidedBy" character varying(120) NOT NULL,
                "DecisionStatus" character varying(32) NOT NULL,
                "Notes" character varying(500) NOT NULL,
                "DateLabel" character varying(48) NOT NULL,
                "RecordedAtUtc" timestamp with time zone NOT NULL,
                CONSTRAINT "PK_WarehouseExceptionDecisionHistories" PRIMARY KEY ("Id")
            );
            CREATE INDEX IF NOT EXISTS "IX_WarehouseExceptionDecisionHistories_WarehouseCode_RecordedAtUtc"
            ON "WarehouseExceptionDecisionHistories" ("WarehouseCode", "RecordedAtUtc");
            """, ct);
}

/// <summary>
/// Persisted per-staff working hours, weekly working days, and manager-assigned duties.
/// </summary>
public sealed class WarehouseStaffDutySchedule
{
    public Guid Id { get; set; }
    public string WarehouseCode { get; set; } = "WH_001";
    public string StaffUsername { get; set; } = string.Empty;
    public string StaffId { get; set; } = string.Empty;
    public string StaffName { get; set; } = string.Empty;
    public string WorkingHours { get; set; } = "08:00 AM - 05:00 PM";
    public int WorkDaysPerWeek { get; set; } = 5;
    public string WorkingDays { get; set; } = "Mon, Tue, Wed, Thu, Fri";
    public string AssignedDutiesJson { get; set; } = "[]";
    public string UpdatedBy { get; set; } = string.Empty;
    public DateTimeOffset UpdatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public int Version { get; set; } = 1;
}

internal static class WarehouseStaffDutyScheduleSchema
{
    public static Task EnsureTableAsync(ApplicationDbContext db, CancellationToken ct) =>
        db.Database.ExecuteSqlRawAsync("""
            CREATE TABLE IF NOT EXISTS "WarehouseStaffDutySchedules" (
                "Id" uuid NOT NULL,
                "WarehouseCode" character varying(32) NOT NULL,
                "StaffUsername" character varying(120) NOT NULL,
                "StaffId" character varying(64) NOT NULL,
                "StaffName" character varying(160) NOT NULL,
                "WorkingHours" character varying(80) NOT NULL,
                "WorkDaysPerWeek" integer NOT NULL,
                "WorkingDays" character varying(120) NOT NULL,
                "AssignedDutiesJson" character varying(4000) NOT NULL DEFAULT '[]',
                "UpdatedBy" character varying(120) NOT NULL,
                "UpdatedAtUtc" timestamp with time zone NOT NULL,
                "Version" integer NOT NULL DEFAULT 1,
                CONSTRAINT "PK_WarehouseStaffDutySchedules" PRIMARY KEY ("Id")
            );
            CREATE UNIQUE INDEX IF NOT EXISTS "IX_WarehouseStaffDutySchedules_WarehouseCode_StaffUsername"
            ON "WarehouseStaffDutySchedules" ("WarehouseCode", "StaffUsername");
            """, ct);
}

/// <summary>
/// Permanent audit ledger of approved branch requests (retained beyond the 2-day active window).
/// </summary>
public sealed class WarehouseApprovedRequestHistoryRecord
{
    public Guid Id { get; set; }
    public string WarehouseCode { get; set; } = "WH_001";
    public string RequestCode { get; set; } = string.Empty;
    public string BranchCode { get; set; } = string.Empty;
    public string BranchName { get; set; } = string.Empty;
    public string ItemsSummary { get; set; } = string.Empty;
    public int TotalUnits { get; set; }
    public string ApprovedBy { get; set; } = string.Empty;
    public string ApprovedAtLabel { get; set; } = string.Empty;
    public DateTimeOffset ApprovedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset RecordedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

/// <summary>
/// Permanent audit ledger of completed branch dispatches (retained beyond the 2-day active window).
/// </summary>
public sealed class WarehouseCompletedDispatchHistoryRecord
{
    public Guid Id { get; set; }
    public string WarehouseCode { get; set; } = "WH_001";
    public string TaskCode { get; set; } = string.Empty;
    public string RequestCode { get; set; } = string.Empty;
    public string PackingSlipId { get; set; } = string.Empty;
    public string BranchCode { get; set; } = string.Empty;
    public string BranchName { get; set; } = string.Empty;
    public string Sku { get; set; } = string.Empty;
    public string ProductName { get; set; } = string.Empty;
    public int Units { get; set; }
    public string StaffMember { get; set; } = string.Empty;
    public string ApprovedBy { get; set; } = string.Empty;
    public string CompletedAtLabel { get; set; } = string.Empty;
    public DateTimeOffset CompletedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset RecordedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

internal static class WarehouseFulfillmentHistorySchema
{
    public static Task EnsureTablesAsync(ApplicationDbContext db, CancellationToken ct)
    {
        if (!db.Database.IsRelational()) return Task.CompletedTask;
        if (db.Database.IsNpgsql())
        {
            return db.Database.ExecuteSqlRawAsync("""
                CREATE TABLE IF NOT EXISTS "WarehouseApprovedRequestHistories" (
                    "Id" uuid NOT NULL,
                    "WarehouseCode" character varying(32) NOT NULL,
                    "RequestCode" character varying(32) NOT NULL,
                    "BranchCode" character varying(32) NOT NULL,
                    "BranchName" character varying(160) NOT NULL,
                    "ItemsSummary" character varying(500) NOT NULL,
                    "TotalUnits" integer NOT NULL,
                    "ApprovedBy" character varying(120) NOT NULL,
                    "ApprovedAtLabel" character varying(64) NOT NULL,
                    "ApprovedAtUtc" timestamp with time zone NOT NULL,
                    "RecordedAtUtc" timestamp with time zone NOT NULL,
                    CONSTRAINT "PK_WarehouseApprovedRequestHistories" PRIMARY KEY ("Id")
                );
                CREATE INDEX IF NOT EXISTS "IX_WarehouseApprovedRequestHistories_WarehouseCode_ApprovedAtUtc"
                ON "WarehouseApprovedRequestHistories" ("WarehouseCode", "ApprovedAtUtc");

                CREATE TABLE IF NOT EXISTS "WarehouseCompletedDispatchHistories" (
                    "Id" uuid NOT NULL,
                    "WarehouseCode" character varying(32) NOT NULL,
                    "TaskCode" character varying(32) NOT NULL,
                    "RequestCode" character varying(32) NOT NULL,
                    "PackingSlipId" character varying(32) NOT NULL,
                    "BranchCode" character varying(32) NOT NULL,
                    "BranchName" character varying(160) NOT NULL,
                    "Sku" character varying(64) NOT NULL,
                    "ProductName" character varying(200) NOT NULL,
                    "Units" integer NOT NULL,
                    "StaffMember" character varying(120) NOT NULL,
                    "ApprovedBy" character varying(120) NOT NULL,
                    "CompletedAtLabel" character varying(64) NOT NULL,
                    "CompletedAtUtc" timestamp with time zone NOT NULL,
                    "RecordedAtUtc" timestamp with time zone NOT NULL,
                    CONSTRAINT "PK_WarehouseCompletedDispatchHistories" PRIMARY KEY ("Id")
                );
                CREATE INDEX IF NOT EXISTS "IX_WarehouseCompletedDispatchHistories_WarehouseCode_CompletedAtUtc"
                ON "WarehouseCompletedDispatchHistories" ("WarehouseCode", "CompletedAtUtc");
                """, ct);
        }

        return db.Database.ExecuteSqlRawAsync("""
            CREATE TABLE IF NOT EXISTS "WarehouseApprovedRequestHistories" (
                "Id" TEXT NOT NULL PRIMARY KEY,
                "WarehouseCode" TEXT NOT NULL,
                "RequestCode" TEXT NOT NULL,
                "BranchCode" TEXT NOT NULL,
                "BranchName" TEXT NOT NULL,
                "ItemsSummary" TEXT NOT NULL,
                "TotalUnits" INTEGER NOT NULL,
                "ApprovedBy" TEXT NOT NULL,
                "ApprovedAtLabel" TEXT NOT NULL,
                "ApprovedAtUtc" TEXT NOT NULL,
                "RecordedAtUtc" TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS "IX_WarehouseApprovedRequestHistories_WarehouseCode_ApprovedAtUtc"
            ON "WarehouseApprovedRequestHistories" ("WarehouseCode", "ApprovedAtUtc");

            CREATE TABLE IF NOT EXISTS "WarehouseCompletedDispatchHistories" (
                "Id" TEXT NOT NULL PRIMARY KEY,
                "WarehouseCode" TEXT NOT NULL,
                "TaskCode" TEXT NOT NULL,
                "RequestCode" TEXT NOT NULL,
                "PackingSlipId" TEXT NOT NULL,
                "BranchCode" TEXT NOT NULL,
                "BranchName" TEXT NOT NULL,
                "Sku" TEXT NOT NULL,
                "ProductName" TEXT NOT NULL,
                "Units" INTEGER NOT NULL,
                "StaffMember" TEXT NOT NULL,
                "ApprovedBy" TEXT NOT NULL,
                "CompletedAtLabel" TEXT NOT NULL,
                "CompletedAtUtc" TEXT NOT NULL,
                "RecordedAtUtc" TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS "IX_WarehouseCompletedDispatchHistories_WarehouseCode_CompletedAtUtc"
            ON "WarehouseCompletedDispatchHistories" ("WarehouseCode", "CompletedAtUtc");
            """, ct);
    }

    public static async Task InsertApprovedRequestAsync(
        ApplicationDbContext db,
        WarehouseApprovedRequestHistoryRecord record,
        CancellationToken ct)
    {
        if (!db.Database.IsRelational()) return;
        await db.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO "WarehouseApprovedRequestHistories"
                ("Id", "WarehouseCode", "RequestCode", "BranchCode", "BranchName", "ItemsSummary",
                 "TotalUnits", "ApprovedBy", "ApprovedAtLabel", "ApprovedAtUtc", "RecordedAtUtc")
            VALUES
                ({record.Id}, {record.WarehouseCode}, {record.RequestCode}, {record.BranchCode}, {record.BranchName}, {record.ItemsSummary},
                 {record.TotalUnits}, {record.ApprovedBy}, {record.ApprovedAtLabel}, {record.ApprovedAtUtc}, {record.RecordedAtUtc})
            """, ct);
    }

    public static async Task InsertCompletedDispatchAsync(
        ApplicationDbContext db,
        WarehouseCompletedDispatchHistoryRecord record,
        CancellationToken ct)
    {
        if (!db.Database.IsRelational()) return;
        await db.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO "WarehouseCompletedDispatchHistories"
                ("Id", "WarehouseCode", "TaskCode", "RequestCode", "PackingSlipId", "BranchCode", "BranchName",
                 "Sku", "ProductName", "Units", "StaffMember", "ApprovedBy", "CompletedAtLabel", "CompletedAtUtc", "RecordedAtUtc")
            VALUES
                ({record.Id}, {record.WarehouseCode}, {record.TaskCode}, {record.RequestCode}, {record.PackingSlipId}, {record.BranchCode}, {record.BranchName},
                 {record.Sku}, {record.ProductName}, {record.Units}, {record.StaffMember}, {record.ApprovedBy}, {record.CompletedAtLabel}, {record.CompletedAtUtc}, {record.RecordedAtUtc})
            """, ct);
    }

    public static async Task<List<WarehouseApprovedRequestHistoryRecord>> ReadApprovedRequestsAsync(
        ApplicationDbContext db,
        string warehouseCode,
        CancellationToken ct)
    {
        var result = new List<WarehouseApprovedRequestHistoryRecord>();
        if (!db.Database.IsRelational()) return result;

        var conn = db.Database.GetDbConnection();
        var openedHere = conn.State != System.Data.ConnectionState.Open;
        if (openedHere) await conn.OpenAsync(ct);
        try
        {
            await using var cmd = conn.CreateCommand();
            cmd.CommandText = """
                SELECT "Id", "WarehouseCode", "RequestCode", "BranchCode", "BranchName", "ItemsSummary",
                       "TotalUnits", "ApprovedBy", "ApprovedAtLabel", "ApprovedAtUtc", "RecordedAtUtc"
                FROM "WarehouseApprovedRequestHistories"
                WHERE "WarehouseCode" = @wh
                ORDER BY "ApprovedAtUtc" DESC
                """;
            var p = cmd.CreateParameter();
            p.ParameterName = "@wh";
            p.Value = warehouseCode;
            cmd.Parameters.Add(p);

            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
            {
                result.Add(new WarehouseApprovedRequestHistoryRecord
                {
                    Id = reader.GetFieldValue<object>(0) is Guid g ? g : Guid.Parse(reader.GetString(0)),
                    WarehouseCode = reader.GetString(1),
                    RequestCode = reader.GetString(2),
                    BranchCode = reader.GetString(3),
                    BranchName = reader.GetString(4),
                    ItemsSummary = reader.GetString(5),
                    TotalUnits = reader.GetInt32(6),
                    ApprovedBy = reader.GetString(7),
                    ApprovedAtLabel = reader.GetString(8),
                    ApprovedAtUtc = ReadDateTimeOffset(reader, 9),
                    RecordedAtUtc = ReadDateTimeOffset(reader, 10),
                });
            }
        }
        finally
        {
            if (openedHere) await conn.CloseAsync();
        }
        return result;
    }

    public static async Task<List<WarehouseCompletedDispatchHistoryRecord>> ReadCompletedDispatchesAsync(
        ApplicationDbContext db,
        string warehouseCode,
        CancellationToken ct)
    {
        var result = new List<WarehouseCompletedDispatchHistoryRecord>();
        if (!db.Database.IsRelational()) return result;

        var conn = db.Database.GetDbConnection();
        var openedHere = conn.State != System.Data.ConnectionState.Open;
        if (openedHere) await conn.OpenAsync(ct);
        try
        {
            await using var cmd = conn.CreateCommand();
            cmd.CommandText = """
                SELECT "Id", "WarehouseCode", "TaskCode", "RequestCode", "PackingSlipId", "BranchCode", "BranchName",
                       "Sku", "ProductName", "Units", "StaffMember", "ApprovedBy", "CompletedAtLabel", "CompletedAtUtc", "RecordedAtUtc"
                FROM "WarehouseCompletedDispatchHistories"
                WHERE "WarehouseCode" = @wh
                ORDER BY "CompletedAtUtc" DESC
                """;
            var p = cmd.CreateParameter();
            p.ParameterName = "@wh";
            p.Value = warehouseCode;
            cmd.Parameters.Add(p);

            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
            {
                result.Add(new WarehouseCompletedDispatchHistoryRecord
                {
                    Id = reader.GetFieldValue<object>(0) is Guid g ? g : Guid.Parse(reader.GetString(0)),
                    WarehouseCode = reader.GetString(1),
                    TaskCode = reader.GetString(2),
                    RequestCode = reader.GetString(3),
                    PackingSlipId = reader.GetString(4),
                    BranchCode = reader.GetString(5),
                    BranchName = reader.GetString(6),
                    Sku = reader.GetString(7),
                    ProductName = reader.GetString(8),
                    Units = reader.GetInt32(9),
                    StaffMember = reader.GetString(10),
                    ApprovedBy = reader.GetString(11),
                    CompletedAtLabel = reader.GetString(12),
                    CompletedAtUtc = ReadDateTimeOffset(reader, 13),
                    RecordedAtUtc = ReadDateTimeOffset(reader, 14),
                });
            }
        }
        finally
        {
            if (openedHere) await conn.CloseAsync();
        }
        return result;
    }

    private static DateTimeOffset ReadDateTimeOffset(System.Data.Common.DbDataReader reader, int ordinal)
    {
        var raw = reader.GetValue(ordinal);
        return raw switch
        {
            DateTimeOffset dto => dto,
            DateTime dt => new DateTimeOffset(DateTime.SpecifyKind(dt, DateTimeKind.Utc)),
            string s => DateTimeOffset.Parse(s, System.Globalization.CultureInfo.InvariantCulture),
            _ => DateTimeOffset.UtcNow,
        };
    }
}
