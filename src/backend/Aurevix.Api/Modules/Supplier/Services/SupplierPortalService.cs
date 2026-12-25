using System.Text.Json;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Purchasing.Notifications;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Supplier;

/// <summary>
/// Shared work behind the supplier portal and its Purchasing side. Each part has its own file:
/// Workspace (screens), Orders (order details), Release (buyer sends an order) and Receiving (warehouse).
/// </summary>
public sealed partial class SupplierPortalService(
    ApplicationDbContext db,
    SupplierDirectory directory,
    TimeProvider clock,
    PurchasingEmailOutboxService emailOutbox
)
{
    public DateTimeOffset Now => clock.GetUtcNow();
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public static string Serialize(Offer offer) => JsonSerializer.Serialize(offer, Json);

    /// <summary>Adds one line to the activity list of the supplier and the buyer. The caller saves it.</summary>
    public SupplierEvent RecordEvent(
        string supplier,
        string? buyer,
        bool fromBuyer,
        string kind,
        string reference,
        string status,
        string text
    )
    {
        var supplierEvent = new SupplierEvent
        {
            SupplierId = supplier,
            BuyerId = buyer,
            FromBuyer = fromBuyer,
            Kind = kind,
            Reference = reference,
            Status = status,
            Text = text,
            At = Now,
        };
        db.SupplierEvents.Add(supplierEvent);
        return supplierEvent;
    }

    public IQueryable<SupplierOrder> Orders =>
        db.SupplierOrders.Include(x => x.Revision).ThenInclude(x => x.Lines).Include(x => x.Prices).AsSplitQuery();
}
