using System.Text.Encodings.Web;
using Aurevix.Api.Shared.Email;

namespace Aurevix.Api.Modules.Purchasing.Notifications;

public sealed record PurchasingEmailContent(string Subject, string HtmlBody, string TextBody);

public static class PurchasingEmailTemplateBuilder
{
    public static PurchasingEmailContent Build(EmailOutboxMessage message)
    {
        var (title, description, nextAction) = message.EventType switch
        {
            PurchasingEmailEventType.PurchaseOrderIssued => (
                "Purchase order issued",
                "A purchase order has been issued to your Supplier account.",
                "Sign in to the Supplier portal to review the order."
            ),
            PurchasingEmailEventType.SupplierResponseUpdated => (
                "Supplier response updated",
                "A Supplier has updated the response to a purchase order.",
                "Review the latest response in the Purchasing workspace."
            ),
            PurchasingEmailEventType.SupplierShipmentUpdated => (
                "Shipment update recorded",
                "A Supplier has recorded a shipment status update.",
                "Review the delivery update and coordinate with the receiving Warehouse."
            ),
            PurchasingEmailEventType.SupplierInvoiceIssued => (
                "Invoice issued",
                "A Supplier has issued an invoice for a purchase order.",
                "Review the invoice in the Supplier portal."
            ),
            PurchasingEmailEventType.SupplierProposalSubmitted => (
                "Supplier proposal submitted",
                "A Supplier has submitted a proposal for your review.",
                "Review the proposal in the Purchasing workspace."
            ),
            PurchasingEmailEventType.SupplierProposalReviewed => (
                "Supplier proposal reviewed",
                "A Purchasing Manager has recorded a decision on your proposal.",
                "Sign in to the Supplier portal to review the decision."
            ),
            PurchasingEmailEventType.GoodsReceiptRecorded => (
                "Warehouse goods receipt recorded",
                "The Warehouse has recorded goods received against a purchase order.",
                "Review the receipt and outstanding quantities in the Purchasing workspace."
            ),
            _ => throw new ArgumentOutOfRangeException(nameof(message), "Unsupported purchasing email event."),
        };

        var reference = message.Reference.Trim();
        var status = message.Status.Trim();
        var date = message
            .OccurredAtUtc.ToUniversalTime()
            .ToString("yyyy-MM-dd HH:mm 'UTC'", System.Globalization.CultureInfo.InvariantCulture);
        var subject = $"AUREVIX: {title} ({reference})";
        var text = $"""
            AUREVIX IMS
            {title}

            {description}

            Reference: {reference}
            Status: {status}
            Date and time: {date}

            Next action: {nextAction}

            Automated AUREVIX notification.
            """;

        var safeTitle = HtmlEncoder.Default.Encode(title);
        var safeDescription = HtmlEncoder.Default.Encode(description);
        var safeReference = HtmlEncoder.Default.Encode(reference);
        var safeStatus = HtmlEncoder.Default.Encode(status);
        var safeDate = HtmlEncoder.Default.Encode(date);
        var safeNextAction = HtmlEncoder.Default.Encode(nextAction);
        var html = $"""
            <!doctype html>
            <html lang="en">
            <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>{safeTitle} | AUREVIX IMS</title></head>
            <body style="margin:0;padding:24px 12px;background:#f3f6fb;font-family:Arial,Helvetica,sans-serif;color:#243247">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#fff;border-radius:14px;overflow:hidden">
                <tr><td style="padding:26px;text-align:center;background:#142b50">
                  <img src="cid:aurevix-logo" alt="AUREVIX IMS" width="164" style="display:block;width:164px;max-width:100%;height:auto;margin:0 auto 16px">
                  <div style="color:#fff;font-size:22px;font-weight:700">{safeTitle}</div>
                  <div style="margin-top:7px;color:#d7e2f1;font-size:11px;letter-spacing:1.4px">INVENTORY MANAGEMENT SYSTEM</div>
                </td></tr>
                <tr><td style="padding:30px 34px">
                  <p style="margin:0 0 20px;color:#526176;font-size:15px;line-height:24px">{safeDescription}</p>
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5fb;border:1px solid #e1e9f4;border-radius:10px">
                    <tr><td style="padding:17px 20px;color:#34445a;font-size:14px;line-height:24px">
                      <strong>Reference:</strong> {safeReference}<br>
                      <strong>Status:</strong> {safeStatus}<br>
                      <strong>Date and time:</strong> {safeDate}
                    </td></tr>
                  </table>
                  <p style="margin:22px 0 0;color:#526176;font-size:14px;line-height:22px"><strong>Next action:</strong> {safeNextAction}</p>
                </td></tr>
                <tr><td style="padding:18px 24px;text-align:center;background:#f8fafc;border-top:1px solid #edf1f6">
                  <strong style="color:#34445a;font-size:12px;letter-spacing:1px">AUREVIX IMS</strong>
                  <p style="margin:7px 0 0;color:#94a3b8;font-size:11px">Automated notification. Please do not reply.</p>
                </td></tr>
              </table>
            </body>
            </html>
            """;

        return new PurchasingEmailContent(subject, html, text);
    }
}
