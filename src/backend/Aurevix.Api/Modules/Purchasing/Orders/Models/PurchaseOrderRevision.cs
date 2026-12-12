namespace Aurevix.Api.Modules.Purchasing.Orders;

/// <summary>
/// Immutable snapshot of a saved Draft revision. Revisions are append-only through the API.
/// </summary>
public sealed class PurchaseOrderRevision
{
    public Guid Id { get; set; }
    public Guid PurchaseOrderId { get; set; }
    public PurchaseOrder? PurchaseOrder { get; set; }
    public string Reference { get; set; } = string.Empty;
    public int Revision { get; set; }
    public string Status { get; set; } = PurchaseOrder.DraftStatus;
    public string SupplierId { get; set; } = string.Empty;
    public string SupplierNameSnapshot { get; set; } = string.Empty;
    public string WarehouseId { get; set; } = string.Empty;
    public string WarehouseNameSnapshot { get; set; } = string.Empty;
    public DateTimeOffset OrderCreatedAtUtc { get; set; }
    public string CreatedByUserId { get; set; } = string.Empty;
    public DateOnly? ExpectedDeliveryDate { get; set; }
    public string? Notes { get; set; }
    public string ChangedByUserId { get; set; } = string.Empty;
    public string ChangedByUsernameSnapshot { get; set; } = string.Empty;
    public DateTimeOffset ChangedAtUtc { get; set; }
    public List<PurchaseOrderRevisionLine> Lines { get; set; } = [];
}

public sealed class PurchaseOrderRevisionLine
{
    public Guid Id { get; set; }
    public Guid PurchaseOrderRevisionId { get; set; }
    public PurchaseOrderRevision? RevisionSnapshot { get; set; }
    public int LineNumber { get; set; }
    public string ProductId { get; set; } = string.Empty;
    public string ProductCodeSnapshot { get; set; } = string.Empty;
    public string ProductNameSnapshot { get; set; } = string.Empty;
    public string UnitSnapshot { get; set; } = string.Empty;
    public int Quantity { get; set; }
}
