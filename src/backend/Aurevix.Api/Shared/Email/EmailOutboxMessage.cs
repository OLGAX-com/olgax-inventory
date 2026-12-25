namespace Aurevix.Api.Shared.Email;

public enum EmailOutboxStatus
{
    Pending,
    Processing,
    Sent,
    Failed,
    Suppressed,
}

public enum EmailRecipientRole
{
    PurchasingManager,
    Supplier,
}

public enum EmailNotificationPreference
{
    SupplierResponses,
    DeliveryUpdates,
    InvoiceUpdates,
    SupplierNotifications,
}

public enum PurchasingEmailEventType
{
    PurchaseOrderIssued,
    SupplierResponseUpdated,
    SupplierShipmentUpdated,
    SupplierInvoiceIssued,
    SupplierProposalSubmitted,
    SupplierProposalReviewed,
    GoodsReceiptRecorded,
}

public sealed class EmailOutboxMessage
{
    public Guid Id { get; set; }
    public Guid SupplierEventId { get; set; }
    public string RecipientUserId { get; set; } = string.Empty;
    public EmailRecipientRole RecipientRole { get; set; }
    public EmailNotificationPreference Preference { get; set; }
    public PurchasingEmailEventType EventType { get; set; }
    public string Reference { get; set; } = string.Empty;
    public string Status { get; set; } = string.Empty;
    public DateTimeOffset OccurredAtUtc { get; set; }
    public EmailOutboxStatus DeliveryStatus { get; set; } = EmailOutboxStatus.Pending;
    public int AttemptCount { get; set; }
    public DateTimeOffset NextAttemptAtUtc { get; set; }
    public DateTimeOffset? LeaseExpiresAtUtc { get; set; }
    public DateTimeOffset? SentAtUtc { get; set; }
    public DateTimeOffset? FailedAtUtc { get; set; }
    public string? LastFailureCode { get; set; }
    public int Version { get; set; } = 1;
}
