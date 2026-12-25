using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;
using Aurevix.Api.Common.Validation;

namespace Aurevix.Api.Modules.Supplier;

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record ProfileInput(
    [Required, MaxLength(120)] string Name,
    [MaxLength(32)] string Phone,
    [MaxLength(140)] string Company,
    string Theme,
    bool Notifications,
    int Version
);

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record Offer(
    [MaxLength(160)] string Name,
    [MaxLength(80)] string Sku,
    [MaxLength(100)] string Category,
    [MaxLength(60)] string Unit,
    [MaxLength(120)] string Brand,
    [MaxLength(100)] string Origin,
    [MaxLength(2000)] string Description,
    [MaxLength(18)] string Price,
    [MaxLength(9)] string Moq,
    [MaxLength(9)] string Stock,
    [MaxLength(140)] string Lead,
    [MaxLength(200)] string Shelf,
    [MaxLength(160)] string Validity,
    [MaxLength(1000)] string Message
);

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record ProposalInput(
    Guid? Id,
    int Version,
    string? BuyerId,
    bool Submit,
    Offer? Details,
    [MaxLength(50), NoEmptyItems] SupplierProposalLineInput[]? Lines = null
);

public sealed record SupplierProposalLineInput(
    Guid ProductSkuId,
    [Range(1, int.MaxValue)] int ProposedOrderQuantity,
    [Range(typeof(decimal), "0.01", "999999999999.99")] decimal UnitPrice,
    [Range(1, int.MaxValue)] int MinimumOrderQuantity,
    [Range(typeof(decimal), "0", "9999999999999.999")] decimal? AvailableQuantity
);

public sealed record SupplierProposalLineView(
    Guid ProductSkuId,
    Guid? VariantId,
    string Sku,
    string Product,
    string Unit,
    int ProposedOrderQuantity,
    decimal UnitPrice,
    int MinimumOrderQuantity,
    decimal? AvailableQuantity
);

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record DecisionInput(int Version, [Required] string Status, [MaxLength(500)] string Note);

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record ReleaseInput(int Revision, [Required, MinLength(1), MaxLength(50)] decimal[] UnitPrices);

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record MessageInput([Required, MaxLength(450)] string ContactId, [Required, MaxLength(2000)] string Text);

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record InvoiceInput(int Version);

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record DeliveryNoteInput(
    int Version,
    [Required, MinLength(1), MaxLength(50), NoEmptyItems] DeliveryNoteLineInput[] Lines
);

public sealed record DeliveryNoteLineInput([Required, MaxLength(80)] string Sku, [Range(1, int.MaxValue)] int Quantity);

public sealed record DeliveryNoteLineView(string Sku, string Product, string Unit, int Quantity);

public sealed record DeliveryNoteView(
    Guid Id,
    string Reference,
    string PurchaseOrderReference,
    DateTimeOffset IssuedAt,
    string Supplier,
    string Warehouse,
    DeliveryNoteLineView[] Lines
);

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record ReturnInput(
    Guid ReceiptLineId,
    [Range(1, int.MaxValue)] int Quantity,
    [Required] string Reason,
    [Required, MaxLength(500)] string Note
);

public sealed record PortalLine(
    string Sku,
    string Product,
    string Unit,
    int Quantity,
    decimal UnitPrice,
    long Received
);

public sealed record ReceiptView(
    string Reference,
    DateTimeOffset Date,
    string Sku,
    string Product,
    int Received,
    string Status
);

public sealed record ReturnView(
    Guid Id,
    string Product,
    string Sku,
    string Receipt,
    int Quantity,
    string Reason,
    string Note,
    DateTimeOffset Date
);

public sealed record PortalOrder(
    Guid Id,
    string Reference,
    string Supplier,
    string Warehouse,
    DateOnly? Due,
    DateTimeOffset IssuedAt,
    string Response,
    string? Shipment,
    string Note,
    int Version,
    PortalLine[] Lines,
    ReceiptView[] Receipts,
    ReturnView[] Returns,
    bool Received,
    DateTimeOffset? InvoicedAt,
    decimal Total,
    string[] Responses,
    string[] Shipments,
    bool CanInvoice,
    DeliveryNoteView[] DeliveryNotes
);
