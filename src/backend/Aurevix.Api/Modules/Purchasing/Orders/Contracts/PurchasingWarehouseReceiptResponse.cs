namespace Aurevix.Api.Modules.Purchasing.Orders.Contracts;

public sealed record PurchasingWarehouseReceiptResponse(
    Guid Id,
    Guid PurchaseOrderId,
    string PurchaseOrderReference,
    string ReceiptCode,
    string SupplierNameRecorded,
    string Status,
    DateTimeOffset ReceivedAtUtc,
    string ReceivedBy,
    IReadOnlyList<PurchasingWarehouseReceiptLineResponse> Lines
);

public sealed record PurchasingWarehouseReceiptLineResponse(
    string Sku,
    string ProductName,
    int OrderedQuantity,
    int ReceivedQuantity
);
