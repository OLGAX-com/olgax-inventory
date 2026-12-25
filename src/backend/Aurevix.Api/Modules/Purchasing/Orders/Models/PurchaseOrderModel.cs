using Aurevix.Api.Auth;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Purchasing.Orders;

/// <summary>Tables of purchase orders and their saved revisions.</summary>
internal static class PurchaseOrderModel
{
    internal static void Configure(ModelBuilder builder)
    {
        builder.Entity<PurchaseOrder>(entity =>
        {
            entity.HasKey(order => order.Id);
            entity.Property(order => order.Reference).HasMaxLength(32).IsRequired();
            entity.Property(order => order.Status).HasMaxLength(16).IsRequired();
            entity.Property(order => order.SupplierId).HasMaxLength(128).IsRequired();
            entity.Property(order => order.SupplierNameSnapshot).HasMaxLength(160).IsRequired();
            entity.Property(order => order.WarehouseId).HasMaxLength(128).IsRequired();
            entity.Property(order => order.WarehouseNameSnapshot).HasMaxLength(160).IsRequired();
            entity.Property(order => order.Notes).HasMaxLength(2000);
            entity.Property(order => order.CreatedByUserId).HasMaxLength(450).IsRequired();
            entity.Property(order => order.CreatedAtUtc).IsRequired();
            entity.Property(order => order.UpdatedAtUtc).IsRequired();
            entity.Property(order => order.Revision).IsConcurrencyToken();
            entity.ToTable(table => table.HasCheckConstraint("CK_PurchaseOrders_DraftOnly", "\"Status\" = 'Draft'"));
            entity.HasIndex(order => order.Reference).IsUnique();
            entity.HasIndex(order => new
            {
                order.CreatedByUserId,
                order.Status,
                order.UpdatedAtUtc,
            });
            entity.HasIndex(order => order.SupplierId);
            entity.HasIndex(order => order.WarehouseId);
            entity
                .HasOne<ApplicationUser>()
                .WithMany()
                .HasForeignKey(order => order.CreatedByUserId)
                .OnDelete(DeleteBehavior.Restrict);
            // Supplier/Warehouse IDs remain external references until their owners approve shared FKs.
        });

        builder.Entity<PurchaseOrderLine>(entity =>
        {
            entity.HasKey(line => line.Id);
            entity.Property(line => line.ProductId).HasMaxLength(128).IsRequired();
            entity.Property(line => line.ProductCodeSnapshot).HasMaxLength(64).IsRequired();
            entity.Property(line => line.ProductNameSnapshot).HasMaxLength(160).IsRequired();
            entity.Property(line => line.UnitSnapshot).HasMaxLength(64).IsRequired();
            entity.Property(line => line.Quantity).IsRequired();
            entity.ToTable(table =>
                table.HasCheckConstraint("CK_PurchaseOrderLines_Quantity_Positive", "\"Quantity\" > 0")
            );
            entity.HasIndex(line => line.PurchaseOrderId);
            entity.HasIndex(line => line.ProductId);
            entity
                .HasOne(line => line.PurchaseOrder)
                .WithMany(order => order.Lines)
                .HasForeignKey(line => line.PurchaseOrderId)
                .OnDelete(DeleteBehavior.Cascade);
            // Product ID is intentionally not a local FK; product master data has another owner.
        });

        builder.Entity<PurchaseOrderRevision>(entity =>
        {
            entity.HasKey(revision => revision.Id);
            entity.Property(revision => revision.Reference).HasMaxLength(32).IsRequired();
            entity.Property(revision => revision.Status).HasMaxLength(16).IsRequired();
            entity.Property(revision => revision.SupplierId).HasMaxLength(128).IsRequired();
            entity.Property(revision => revision.SupplierNameSnapshot).HasMaxLength(160).IsRequired();
            entity.Property(revision => revision.WarehouseId).HasMaxLength(128).IsRequired();
            entity.Property(revision => revision.WarehouseNameSnapshot).HasMaxLength(160).IsRequired();
            entity.Property(revision => revision.Notes).HasMaxLength(2000);
            entity.Property(revision => revision.CreatedByUserId).HasMaxLength(450).IsRequired();
            entity.Property(revision => revision.ChangedByUserId).HasMaxLength(450).IsRequired();
            entity.Property(revision => revision.ChangedByUsernameSnapshot).HasMaxLength(256).IsRequired();
            entity.ToTable(table =>
                table.HasCheckConstraint("CK_PurchaseOrderRevisions_DraftOnly", "\"Status\" = 'Draft'")
            );
            entity.HasIndex(revision => new { revision.PurchaseOrderId, revision.Revision }).IsUnique();
            entity.HasIndex(revision => new { revision.PurchaseOrderId, revision.ChangedAtUtc });
            entity
                .HasOne(revision => revision.PurchaseOrder)
                .WithMany(order => order.Revisions)
                .HasForeignKey(revision => revision.PurchaseOrderId)
                .OnDelete(DeleteBehavior.Restrict);
            entity
                .HasOne<ApplicationUser>()
                .WithMany()
                .HasForeignKey(revision => revision.ChangedByUserId)
                .OnDelete(DeleteBehavior.Restrict);
            entity
                .HasOne<ApplicationUser>()
                .WithMany()
                .HasForeignKey(revision => revision.CreatedByUserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        builder.Entity<PurchaseOrderRevisionLine>(entity =>
        {
            entity.HasKey(line => line.Id);
            entity.Property(line => line.ProductId).HasMaxLength(128).IsRequired();
            entity.Property(line => line.ProductCodeSnapshot).HasMaxLength(64).IsRequired();
            entity.Property(line => line.ProductNameSnapshot).HasMaxLength(160).IsRequired();
            entity.Property(line => line.UnitSnapshot).HasMaxLength(64).IsRequired();
            entity.ToTable(table =>
            {
                table.HasCheckConstraint("CK_PurchaseOrderRevisionLines_LineNumber_Positive", "\"LineNumber\" > 0");
                table.HasCheckConstraint("CK_PurchaseOrderRevisionLines_Quantity_Positive", "\"Quantity\" > 0");
            });
            entity.HasIndex(line => new { line.PurchaseOrderRevisionId, line.LineNumber }).IsUnique();
            entity
                .HasOne(line => line.RevisionSnapshot)
                .WithMany(revision => revision.Lines)
                .HasForeignKey(line => line.PurchaseOrderRevisionId)
                .OnDelete(DeleteBehavior.Cascade);
        });
    }
}
