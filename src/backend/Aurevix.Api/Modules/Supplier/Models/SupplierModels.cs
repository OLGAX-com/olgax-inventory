using System.ComponentModel.DataAnnotations;
using Aurevix.Api.Auth;
using Aurevix.Api.Modules.Purchasing.Orders;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Supplier;

public sealed class SupplierProfile
{
    [Key] public string UserId { get; set; } = "";
    [MaxLength(140)] public string Company { get; set; } = "";
    [MaxLength(5)] public string Theme { get; set; } = "light";
    public bool Notifications { get; set; } = true;
    [ConcurrencyCheck] public int Version { get; set; }
}

// Publication is an explicit grant on one immutable Purchasing revision.
// A later draft never modifies the supplier's view, price or entitlement.
public sealed class SupplierOrder
{
    [Key] public Guid PurchaseOrderId { get; set; }
    public Guid RevisionId { get; set; }
    public PurchaseOrderRevision Revision { get; set; } = null!;
    public string SupplierId { get; set; } = "";
    public string BuyerId { get; set; } = "";
    public string WarehouseCode { get; set; } = "";
    public DateTimeOffset IssuedAt { get; set; }
    [MaxLength(32)] public string Response { get; set; } = "Awaiting reply";
    [MaxLength(32)] public string? Shipment { get; set; }
    [MaxLength(500)] public string Note { get; set; } = "";
    public DateTimeOffset? InvoicedAt { get; set; }
    [ConcurrencyCheck] public int Version { get; set; } = 1;
    public List<SupplierOrderPrice> Prices { get; set; } = [];
}

public sealed class SupplierOrderPrice
{
    [Key] public Guid RevisionLineId { get; set; }
    public Guid OrderId { get; set; }
    [Precision(14,2)] public decimal UnitPrice { get; set; }
}

public sealed class SupplierReturn
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid OrderId { get; set; }
    public Guid ReceiptLineId { get; set; }
    [MaxLength(10)] public string Reason { get; set; } = "";
    [MaxLength(500)] public string Note { get; set; } = "";
    public int Quantity { get; set; }
    public string ReportedById { get; set; } = "";
    public DateTimeOffset CreatedAt { get; set; }
}

public sealed class SupplierProposal
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string SupplierId { get; set; } = "";
    public string? BuyerId { get; set; }
    public string Details { get; set; } = "";
    [MaxLength(24)] public string Status { get; set; } = "Draft";
    public DateTimeOffset UpdatedAt { get; set; }
    [ConcurrencyCheck] public int Version { get; set; }
}

// A participant-scoped event is also the durable notification. Dismissing it
// never deletes order history or chat. Draft events have no buyer.
public sealed class SupplierEvent
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string SupplierId { get; set; } = "";
    public string? BuyerId { get; set; }
    public bool FromBuyer { get; set; }
    public bool Dismissed { get; set; }
    public bool Read { get; set; }
    [MaxLength(32)] public string Kind { get; set; } = "";
    [MaxLength(80)] public string Reference { get; set; } = "";
    [MaxLength(48)] public string Status { get; set; } = "";
    [MaxLength(2000)] public string Text { get; set; } = "";
    public DateTimeOffset At { get; set; }
}

internal static class SupplierModel
{
    public static void Configure(ModelBuilder model)
    {
        model.Entity<SupplierProfile>().HasOne<ApplicationUser>().WithOne().HasForeignKey<SupplierProfile>(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
        var order = model.Entity<SupplierOrder>();
        order.HasOne<PurchaseOrder>().WithOne().HasForeignKey<SupplierOrder>(x => x.PurchaseOrderId).OnDelete(DeleteBehavior.Restrict);
        order.HasOne(x => x.Revision).WithOne().HasForeignKey<SupplierOrder>(x => x.RevisionId).OnDelete(DeleteBehavior.Restrict);
        order.HasMany(x => x.Prices).WithOne().HasForeignKey(x => x.OrderId);
        model.Entity<SupplierOrderPrice>().HasOne<PurchaseOrderRevisionLine>().WithOne().HasForeignKey<SupplierOrderPrice>(x => x.RevisionLineId).OnDelete(DeleteBehavior.Restrict);
        var returns = model.Entity<SupplierReturn>();
        returns.HasOne<SupplierOrder>().WithMany().HasForeignKey(x => x.OrderId).OnDelete(DeleteBehavior.Restrict);
        returns.HasOne<WarehouseGoodsReceiptLine>().WithMany().HasForeignKey(x => x.ReceiptLineId).OnDelete(DeleteBehavior.Restrict);
        returns.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.ReportedById).OnDelete(DeleteBehavior.Restrict);
        returns.ToTable(t => t.HasCheckConstraint("CK_SupplierReturns_Quantity", "\"Quantity\" > 0"));
        foreach (var type in new[] { typeof(SupplierOrder), typeof(SupplierProposal), typeof(SupplierEvent) })
        {
            model.Entity(type).HasOne(typeof(ApplicationUser)).WithMany().HasForeignKey("SupplierId").OnDelete(DeleteBehavior.Restrict);
            model.Entity(type).HasOne(typeof(ApplicationUser)).WithMany().HasForeignKey("BuyerId").OnDelete(DeleteBehavior.Restrict);
        }
        model.Entity<SupplierEvent>().HasIndex(x => new { x.SupplierId, x.At });
    }
}
