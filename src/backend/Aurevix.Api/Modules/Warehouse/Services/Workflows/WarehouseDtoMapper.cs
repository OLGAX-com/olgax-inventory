using Aurevix.Api.Modules.Warehouse.Contracts;
using Aurevix.Api.Modules.Warehouse.Domain;

namespace Aurevix.Api.Modules.Warehouse;

/// <summary>Turns saved warehouse rows into API answers. Each row type is converted in one place only.</summary>
internal static class WarehouseDtoMapper
{
    public static BranchRequestDto ToDto(WarehouseBranchRequest row) =>
        new(
            row.RequestCode,
            row.BranchName,
            row.BranchCode,
            row.RequestedDateLabel,
            row.Items.Select(i => new BranchRequestItemDto(i.Sku, i.ProductName, i.Quantity)).ToList(),
            row.TotalUnits,
            row.Priority,
            row.Status,
            row.DestinationBay,
            row.Remarks
        );

    public static PickingTaskDto ToDto(WarehousePickingTask row) =>
        new(
            row.TaskCode,
            row.RequestCode,
            row.BranchName,
            row.BranchCode,
            row.Department,
            row.AssignedStaff,
            row.ProductName,
            row.Sku,
            row.Barcode,
            row.BatchNumber,
            row.ExpiryDate,
            row.StorageLocation,
            row.RackShelf,
            row.ApprovedQty,
            row.PickedQty,
            row.RemainingQty,
            row.Status,
            row.Progress,
            row.FefoCompliant,
            row.PackingSlipId,
            row.DiscrepancyNote
        );

    public static RelocationTaskDto ToDto(WarehouseRelocationTask row) =>
        new(
            row.TaskCode,
            row.Sku,
            row.ProductName,
            row.Title,
            row.SourceLocation,
            row.DestLocation,
            row.Quantity,
            row.BatchNumber,
            row.Status,
            row.PriorityTone,
            row.AssignedStaff
        );

    public static StaffTaskDto ToDto(WarehouseStaffTask row) =>
        new(row.TaskCode, row.Title, row.Detail, row.Status, row.Tone, row.ReferenceCode);

    public static StockAdjustmentDto ToDto(WarehouseStockAdjustment row) =>
        new(
            row.AdjustmentCode,
            row.Sku,
            row.ProductName,
            row.Location,
            row.RecordedQty,
            row.CountedQty,
            row.Variance,
            row.Reason,
            row.DateLabel,
            row.ReportedBy,
            row.Status
        );

    public static ExceptionRecordDto ToDto(WarehouseExceptionRecord row) =>
        new(
            row.ExceptionCode,
            row.Sku,
            row.ProductName,
            row.Zone,
            row.ExceptionType,
            row.Severity,
            row.Source,
            row.BatchNumber,
            row.Supplier,
            row.ExpiryDate,
            row.Quantity,
            row.ReportedDateLabel,
            row.ReportedBy,
            row.ManagerStatus,
            row.StaffStatus,
            row.Notes,
            row.ActionRequired
        );

    public static ManagerInstructionDto ToDto(WarehouseManagerInstruction row) =>
        new(
            row.InstructionCode,
            row.Title,
            row.ProductName,
            row.Detail,
            row.Tag,
            row.ActionLabel,
            row.Tone,
            row.Note,
            row.Acknowledged
        );

    public static SopScorecardDto ToDto(WarehouseSopScorecard row) =>
        new(
            row.Department,
            row.Symbol,
            row.Score,
            row.MaxScore,
            row.Status,
            row.Deductions,
            row.Restored,
            row.Movement,
            row.Zones,
            row.KeyFocus
        );

    public static SopFindingDto ToDto(WarehouseSopFinding row) =>
        new(
            row.FindingCode,
            row.Title,
            row.Criterion,
            row.Department,
            row.Zone,
            row.Points,
            row.ManagerStatus,
            row.StaffStatus,
            row.AssignedStaff,
            row.ActionLabel,
            row.ContainmentAction,
            row.EvidenceNote,
            row.EvidenceSubmittedAt
        );

    public static SopChecklistItemDto ToDto(WarehouseSopChecklistItem row) =>
        new(
            row.Code,
            row.Title,
            row.Description,
            row.IsChecked,
            row.UpdatedBy,
            row.UpdatedAtUtc.ToLocalTime().ToString("dd MMM, HH:mm")
        );

    public static StaffMemberDto ToDto(WarehouseStaffMemberRecord row) =>
        new(
            row.EmployeeCode,
            row.Name,
            row.Username,
            row.RoleTitle,
            row.Zone,
            row.Shift,
            row.Status,
            row.Phone,
            row.Email,
            row.CompletedTasks
        );

    public static NotificationDto ToDto(WarehouseNotificationRecord row) =>
        new(
            row.Id.ToString(),
            row.Title,
            row.Detail,
            row.CreatedAtUtc.ToUniversalTime().ToString("dd MMM yyyy HH:mm 'UTC'"),
            row.Tone,
            row.Symbol,
            row.CategoryAccent,
            row.IsRead,
            row.TargetPage
        );

    public static ReplenishmentRequestDto ToDto(WarehouseReplenishmentRequest row) =>
        new(
            row.ReplenishmentCode,
            row.ItemsSummary,
            row.QuantitiesSummary,
            row.DateLabel,
            row.PurchasingOfficer,
            row.Status,
            row.Notes
        );

    public static GoodsReceiptDto ToDto(WarehouseGoodsReceipt row) =>
        new(
            row.ReceiptCode,
            row.LinkedReference,
            row.SupplierName,
            row.ItemsSummary,
            row.QuantitiesSummary,
            row.ReceivedDateLabel,
            row.ReceivedBy,
            row.Status
        );

    public static KpiRevisionRequestDto ToDto(WarehouseKpiRevisionRequest row) =>
        new(
            row.Id,
            row.KpiCode,
            row.KpiName,
            row.CurrentTarget,
            row.RequestedTarget,
            row.Reason,
            row.RequestedBy,
            row.Status,
            row.CreatedAtUtc.ToLocalTime().ToString("dd MMM, HH:mm")
        );

    public static SupplyAdjustmentRequestDto ToDto(WarehouseSupplyAdjustmentRequest row) =>
        new(
            row.RequestCode,
            row.ProductSummary,
            row.CurrentQtyLabel,
            row.RequestedQtyLabel,
            row.DeliveryFrequency,
            row.EffectiveDate,
            row.Reason,
            row.RequestedBy,
            row.Status
        );
}
