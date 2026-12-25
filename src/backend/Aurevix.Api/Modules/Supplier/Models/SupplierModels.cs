using System.ComponentModel.DataAnnotations;
using Aurevix.Api.Auth;
using Aurevix.Api.Modules.Admin.MasterData;
using Aurevix.Api.Modules.Purchasing.Orders;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Supplier;

public sealed class SupplierProfile
{
    [Key]
    public string UserId { get; set; } = "";

    [MaxLength(140)]
    public string Company { get; set; } = "";

    [MaxLength(5)]
    public string Theme { get; set; } = "light";
    public bool Notifications { get; set; } = true;

    [ConcurrencyCheck]
    public int Version { get; set; }
}

// Publication is an explicit grant on one immutable Purchasing revision.
// A later draft never modifies the supplier's view, price or entitlement.
public sealed class SupplierOrder
{
    [Key]
    public Guid PurchaseOrderId { get; set; }
    public Guid RevisionId { get; set; }
    public PurchaseOrderRevision Revision { get; set; } = null!;
    public string SupplierId { get; set; } = "";
    public string BuyerId { get; set; } = "";
    public string WarehouseCode { get; set; } = "";
    public DateTimeOffset IssuedAt { get; set; }

    [MaxLength(32)]
    public string Response { get; set; } = "Awaiting reply";

    [MaxLength(32)]
    public string? Shipment { get; set; }

    [MaxLength(500)]
    public string Note { get; set; } = "";
    public DateTimeOffset? InvoicedAt { get; set; }

    [ConcurrencyCheck]
    public int Version { get; set; } = 1;
    public List<SupplierOrderPrice> Prices { get; set; } = [];
}

public sealed class SupplierOrderPrice
{
    [Key]
    public Guid RevisionLineId { get; set; }
    public Guid OrderId { get; set; }

    [Precision(14, 2)]
    public decimal UnitPrice { get; set; }
}

// Supplier-issued delivery notes are order linked; their quantities are the
// supplier's declaration and never participate in Warehouse receipt posting.
public sealed class SupplierDeliveryNote
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid PurchaseOrderId { get; set; }
    public SupplierOrder Order { get; set; } = null!;

    [MaxLength(40)]
    public string Reference { get; set; } = "";
    public DateTimeOffset IssuedAt { get; set; }

    [MaxLength(160)]
    public string SupplierName { get; set; } = "";

    [MaxLength(160)]
    public string WarehouseName { get; set; } = "";
    public List<SupplierDeliveryNoteLine> Lines { get; set; } = [];
}

public sealed class SupplierDeliveryNoteLine
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid DeliveryNoteId { get; set; }
    public SupplierDeliveryNote DeliveryNote { get; set; } = null!;
    public Guid RevisionLineId { get; set; }

    [MaxLength(80)]
    public string Sku { get; set; } = "";

    [MaxLength(160)]
    public string ProductName { get; set; } = "";

    [MaxLength(60)]
    public string Unit { get; set; } = "";
    public int Quantity { get; set; }
}

public sealed class SupplierReturn
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid OrderId { get; set; }
    public Guid ReceiptLineId { get; set; }

    [MaxLength(10)]
    public string Reason { get; set; } = "";

    [MaxLength(500)]
    public string Note { get; set; } = "";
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

    [MaxLength(24)]
    public string Status { get; set; } = "Draft";
    public DateTimeOffset UpdatedAt { get; set; }

    [ConcurrencyCheck]
    public int Version { get; set; }
    public List<SupplierProposalLine> Lines { get; set; } = [];
}

public sealed class SupplierProposalLine
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid SupplierProposalId { get; set; }
    public SupplierProposal Proposal { get; set; } = null!;
    public Guid ProductSkuId { get; set; }
    public ProductSku ProductSku { get; set; } = null!;

    [MaxLength(64)]
    public string SkuSnapshot { get; set; } = "";

    [MaxLength(120)]
    public string ProductNameSnapshot { get; set; } = "";

    [MaxLength(80)]
    public string UnitNameSnapshot { get; set; } = "";
    public int ProposedOrderQuantity { get; set; }

    [Precision(14, 2)]
    public decimal UnitPrice { get; set; }
    public int MinimumOrderQuantity { get; set; }

    [Precision(16, 3)]
    public decimal? AvailableQuantity { get; set; }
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

    [MaxLength(32)]
    public string Kind { get; set; } = "";

    [MaxLength(80)]
    public string Reference { get; set; } = "";

    [MaxLength(48)]
    public string Status { get; set; } = "";

    [MaxLength(2000)]
    public string Text { get; set; } = "";
    public DateTimeOffset At { get; set; }
}

internal static class SupplierModel
{
    public static void Configure(ModelBuilder model)
    {
        ConfigureOffers(model);
        model
            .Entity<SupplierProfile>()
            .HasOne<ApplicationUser>()
            .WithOne()
            .HasForeignKey<SupplierProfile>(x => x.UserId)
            .OnDelete(DeleteBehavior.Restrict);
        var order = model.Entity<SupplierOrder>();
        order
            .HasOne<PurchaseOrder>()
            .WithOne()
            .HasForeignKey<SupplierOrder>(x => x.PurchaseOrderId)
            .OnDelete(DeleteBehavior.Restrict);
        order
            .HasOne(x => x.Revision)
            .WithOne()
            .HasForeignKey<SupplierOrder>(x => x.RevisionId)
            .OnDelete(DeleteBehavior.Restrict);
        order.HasMany(x => x.Prices).WithOne().HasForeignKey(x => x.OrderId);
        var deliveryNote = model.Entity<SupplierDeliveryNote>();
        deliveryNote
            .HasOne(x => x.Order)
            .WithMany()
            .HasForeignKey(x => x.PurchaseOrderId)
            .OnDelete(DeleteBehavior.Restrict);
        deliveryNote.HasIndex(x => x.Reference).IsUnique();
        deliveryNote
            .HasMany(x => x.Lines)
            .WithOne(x => x.DeliveryNote)
            .HasForeignKey(x => x.DeliveryNoteId)
            .OnDelete(DeleteBehavior.Cascade);
        deliveryNote.ToTable(t =>
            t.HasCheckConstraint("CK_SupplierDeliveryNotes_Reference", "length(\"Reference\") > 0")
        );
        var deliveryLine = model.Entity<SupplierDeliveryNoteLine>();
        deliveryLine
            .HasOne<PurchaseOrderRevisionLine>()
            .WithMany()
            .HasForeignKey(x => x.RevisionLineId)
            .OnDelete(DeleteBehavior.Restrict);
        deliveryLine.HasIndex(x => new { x.DeliveryNoteId, x.RevisionLineId }).IsUnique();
        deliveryLine.ToTable(t => t.HasCheckConstraint("CK_SupplierDeliveryNoteLines_Quantity", "\"Quantity\" > 0"));
        var proposal = model.Entity<SupplierProposal>();
        proposal
            .HasMany(x => x.Lines)
            .WithOne(x => x.Proposal)
            .HasForeignKey(x => x.SupplierProposalId)
            .OnDelete(DeleteBehavior.Cascade)
            .HasConstraintName("FK_SupplierProposalLines_Proposal");
        var proposalLine = model.Entity<SupplierProposalLine>();
        proposalLine
            .HasOne(x => x.ProductSku)
            .WithMany()
            .HasForeignKey(x => x.ProductSkuId)
            .OnDelete(DeleteBehavior.Restrict)
            .HasConstraintName("FK_SupplierProposalLines_ProductSku");
        proposalLine.HasIndex(x => new { x.SupplierProposalId, x.ProductSkuId }).IsUnique();
        proposalLine.ToTable(table =>
        {
            table.HasCheckConstraint("CK_SupplierProposalLines_ProposedQuantity", "\"ProposedOrderQuantity\" > 0");
            table.HasCheckConstraint("CK_SupplierProposalLines_UnitPrice", "\"UnitPrice\" > 0");
            table.HasCheckConstraint("CK_SupplierProposalLines_MinimumQuantity", "\"MinimumOrderQuantity\" > 0");
            table.HasCheckConstraint(
                "CK_SupplierProposalLines_AvailableQuantity",
                "\"AvailableQuantity\" IS NULL OR \"AvailableQuantity\" >= 0"
            );
        });
        model
            .Entity<SupplierOrderPrice>()
            .HasOne<PurchaseOrderRevisionLine>()
            .WithOne()
            .HasForeignKey<SupplierOrderPrice>(x => x.RevisionLineId)
            .OnDelete(DeleteBehavior.Restrict);
        var returns = model.Entity<SupplierReturn>();
        returns.HasOne<SupplierOrder>().WithMany().HasForeignKey(x => x.OrderId).OnDelete(DeleteBehavior.Restrict);
        returns
            .HasOne<WarehouseGoodsReceiptLine>()
            .WithMany()
            .HasForeignKey(x => x.ReceiptLineId)
            .OnDelete(DeleteBehavior.Restrict);
        returns
            .HasOne<ApplicationUser>()
            .WithMany()
            .HasForeignKey(x => x.ReportedById)
            .OnDelete(DeleteBehavior.Restrict);
        returns.ToTable(t => t.HasCheckConstraint("CK_SupplierReturns_Quantity", "\"Quantity\" > 0"));
        foreach (var type in new[] { typeof(SupplierOrder), typeof(SupplierProposal), typeof(SupplierEvent) })
        {
            model
                .Entity(type)
                .HasOne(typeof(ApplicationUser))
                .WithMany()
                .HasForeignKey("SupplierId")
                .OnDelete(DeleteBehavior.Restrict);
            model
                .Entity(type)
                .HasOne(typeof(ApplicationUser))
                .WithMany()
                .HasForeignKey("BuyerId")
                .OnDelete(DeleteBehavior.Restrict);
        }
        model.Entity<SupplierEvent>().HasIndex(x => new { x.SupplierId, x.At });
    }

    private static void ConfigureOffers(ModelBuilder model)
    {
        var offer = model.Entity<SupplierOffer>();
        offer.HasKey(x => x.Id);
        offer.Property(x => x.SupplierId).HasMaxLength(128).IsRequired();
        offer.Property(x => x.CurrencyCode).HasMaxLength(3).IsRequired();
        offer.Property(x => x.UnitPrice).HasPrecision(14, 2);
        offer.Property(x => x.AvailableQuantity).HasPrecision(16, 3);
        offer.Property(x => x.Status).HasMaxLength(16).IsRequired();
        offer.Property(x => x.Version).IsConcurrencyToken();
        offer.ToTable(table =>
        {
            table.HasCheckConstraint("CK_SupplierOffers_UnitPrice_Positive", "\"UnitPrice\" > 0");
            table.HasCheckConstraint(
                "CK_SupplierOffers_AvailableQuantity_NonNegative",
                "\"AvailableQuantity\" IS NULL OR \"AvailableQuantity\" >= 0"
            );
            table.HasCheckConstraint("CK_SupplierOffers_Version_Positive", "\"Version\" > 0");
            table.HasCheckConstraint("CK_SupplierOffers_Currency_LKR", "\"CurrencyCode\" = 'LKR'");
            table.HasCheckConstraint("CK_SupplierOffers_Status", "\"Status\" IN ('Active', 'Withdrawn')");
        });
        offer.HasIndex(x => new { x.SupplierId, x.ProductSkuId }).IsUnique();
        offer.HasIndex(x => new
        {
            x.ProductSkuId,
            x.Status,
            x.ValidUntilUtc,
        });
        offer.HasOne(x => x.Supplier).WithMany().HasForeignKey(x => x.SupplierId).OnDelete(DeleteBehavior.Restrict);
        offer.HasOne(x => x.ProductSku).WithMany().HasForeignKey(x => x.ProductSkuId).OnDelete(DeleteBehavior.Restrict);

        var revision = model.Entity<SupplierOfferRevision>();
        revision.HasKey(x => x.Id);
        revision.Property(x => x.SkuSnapshot).HasMaxLength(64).IsRequired();
        revision.Property(x => x.ProductNameSnapshot).HasMaxLength(120).IsRequired();
        revision.Property(x => x.UnitNameSnapshot).HasMaxLength(80).IsRequired();
        revision.Property(x => x.CurrencyCode).HasMaxLength(3).IsRequired();
        revision.Property(x => x.UnitPrice).HasPrecision(14, 2);
        revision.Property(x => x.AvailableQuantity).HasPrecision(16, 3);
        revision.Property(x => x.Status).HasMaxLength(16).IsRequired();
        revision.Property(x => x.ActorId).HasMaxLength(128).IsRequired();
        revision.HasIndex(x => new { x.SupplierOfferId, x.Revision }).IsUnique();
        revision
            .HasOne(x => x.Offer)
            .WithMany(x => x.Revisions)
            .HasForeignKey(x => x.SupplierOfferId)
            .OnDelete(DeleteBehavior.Restrict);
        revision.HasOne(x => x.Actor).WithMany().HasForeignKey(x => x.ActorId).OnDelete(DeleteBehavior.Restrict);
    }
}
