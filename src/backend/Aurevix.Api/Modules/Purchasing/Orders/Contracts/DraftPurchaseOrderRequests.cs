using System.ComponentModel.DataAnnotations;

namespace Aurevix.Api.Modules.Purchasing.Orders.Contracts;

public sealed class DraftPurchaseOrderRequest
{
    [Required, StringLength(PurchaseOrderLimits.MaximumReferenceIdLength, MinimumLength = 1)]
    public string SupplierId { get; init; } = string.Empty;

    [Required, StringLength(PurchaseOrderLimits.MaximumReferenceIdLength, MinimumLength = 1)]
    public string WarehouseId { get; init; } = string.Empty;

    public DateOnly? ExpectedDeliveryDate { get; init; }

    [StringLength(PurchaseOrderLimits.MaximumNotesLength)]
    public string? Notes { get; init; }

    [Required, MinLength(1), MaxLength(PurchaseOrderLimits.MaximumLines)]
    public IReadOnlyList<DraftPurchaseOrderLineRequest> Lines { get; init; } = [];
}

public sealed class DraftPurchaseOrderLineRequest
{
    [Required, StringLength(PurchaseOrderLimits.MaximumReferenceIdLength, MinimumLength = 1)]
    public string ProductId { get; init; } = string.Empty;

    [Range(PurchaseOrderLimits.MinimumQuantity, PurchaseOrderLimits.MaximumQuantity)]
    public int Quantity { get; init; }
}

public sealed class PurchaseOrderResponse
{
    public Guid Id { get; init; }
    public string Reference { get; init; } = string.Empty;
    public string Status { get; init; } = PurchaseOrder.DraftStatus;
    public SupplierChoice Supplier { get; init; } = null!;
    public WarehouseChoice Warehouse { get; init; } = null!;
    public DateOnly? ExpectedDeliveryDate { get; init; }
    public string? Notes { get; init; }
    public IReadOnlyList<PurchaseOrderLineResponse> Lines { get; init; } = [];
    public DateTimeOffset CreatedAtUtc { get; init; }
    public DateTimeOffset UpdatedAtUtc { get; init; }
    public int Revision { get; init; }
}

public sealed class PurchaseOrderLineResponse
{
    public Guid Id { get; init; }
    public string ProductId { get; init; } = string.Empty;
    public string ProductCode { get; init; } = string.Empty;
    public string ProductName { get; init; } = string.Empty;
    public string Unit { get; init; } = string.Empty;
    public int Quantity { get; init; }
}

public sealed class PurchaseOrderRevisionResponse
{
    public Guid Id { get; init; }
    public Guid PurchaseOrderId { get; init; }
    public string Reference { get; init; } = string.Empty;
    public int Revision { get; init; }
    public string Status { get; init; } = PurchaseOrder.DraftStatus;
    public string SupplierId { get; init; } = string.Empty;
    public string SupplierName { get; init; } = string.Empty;
    public string WarehouseId { get; init; } = string.Empty;
    public string WarehouseName { get; init; } = string.Empty;
    public DateTimeOffset OrderCreatedAtUtc { get; init; }
    public DateOnly? ExpectedDeliveryDate { get; init; }
    public string? Notes { get; init; }
    public string ChangedByUsername { get; init; } = string.Empty;
    public DateTimeOffset ChangedAtUtc { get; init; }
    public IReadOnlyList<string> Changes { get; init; } = [];
    public IReadOnlyList<PurchaseOrderRevisionLineResponse> Lines { get; init; } = [];
}

public sealed class PurchaseOrderRevisionLineResponse
{
    public int LineNumber { get; init; }
    public string ProductId { get; init; } = string.Empty;
    public string ProductCode { get; init; } = string.Empty;
    public string ProductName { get; init; } = string.Empty;
    public string Unit { get; init; } = string.Empty;
    public int Quantity { get; init; }
}
