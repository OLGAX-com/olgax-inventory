namespace Aurevix.Api.Modules.Purchasing.Orders;

public sealed class PurchaseOrder
{
    public Guid Id { get; set; }
    public string Reference { get; set; } = string.Empty;
    public string Status { get; set; } = DraftStatus;
    public const string DraftStatus = "Draft";
    public string SupplierId { get; set; } = string.Empty;
    public string SupplierNameSnapshot { get; set; } = string.Empty;
    public string WarehouseId { get; set; } = string.Empty;
    public string WarehouseNameSnapshot { get; set; } = string.Empty;
    public DateOnly? ExpectedDeliveryDate { get; set; }
    public string? Notes { get; set; }
    public string CreatedByUserId { get; set; } = string.Empty;
    public DateTimeOffset CreatedAtUtc { get; set; }
    public DateTimeOffset UpdatedAtUtc { get; set; }
    public int Revision { get; set; } = 1;
    public List<PurchaseOrderLine> Lines { get; set; } = [];
    public List<PurchaseOrderRevision> Revisions { get; set; } = [];
}

public sealed class PurchaseOrderLine
{
    public Guid Id { get; set; }
    public Guid PurchaseOrderId { get; set; }
    public PurchaseOrder? PurchaseOrder { get; set; }
    public string ProductId { get; set; } = string.Empty;
    public string ProductCodeSnapshot { get; set; } = string.Empty;
    public string ProductNameSnapshot { get; set; } = string.Empty;
    public string UnitSnapshot { get; set; } = string.Empty;
    public int Quantity { get; set; }
}
