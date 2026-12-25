using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse.Domain;

/// <summary>Tables of zones, shelves, stock and the warehouse audit log.</summary>
internal static class WarehouseInventoryModel
{
    internal static void Configure(ModelBuilder builder)
    {
        builder.Entity<WarehouseZone>(entity =>
        {
            entity.HasKey(item => item.Id);
            entity.Property(item => item.WarehouseCode).HasMaxLength(32).IsRequired();
            entity.Property(item => item.Code).HasMaxLength(32).IsRequired();
            entity.Property(item => item.NormalizedCode).HasMaxLength(32).IsRequired();
            entity.Property(item => item.Name).HasMaxLength(160).IsRequired();
            entity.Property(item => item.Category).HasMaxLength(120).IsRequired();
            entity.Property(item => item.Emoji).HasMaxLength(16).IsRequired();
            entity.Property(item => item.Temperature).HasMaxLength(64).IsRequired();
            entity.Property(item => item.Aisles).HasMaxLength(64).IsRequired();
            entity.Property(item => item.AssignedStaff).HasMaxLength(120).IsRequired();
            entity.Property(item => item.Status).HasMaxLength(32).IsRequired();
            entity.Property(item => item.Description).HasMaxLength(500).IsRequired();
            entity.Property(item => item.Version).IsConcurrencyToken();
            entity.HasIndex(item => new { item.WarehouseCode, item.NormalizedCode }).IsUnique();
            entity.HasIndex(item => new { item.WarehouseCode, item.SortOrder });
        });

        builder.Entity<WarehouseShelfLocation>(entity =>
        {
            entity.HasKey(item => item.Id);
            entity.Property(item => item.WarehouseCode).HasMaxLength(32).IsRequired();
            entity.Property(item => item.LocationCode).HasMaxLength(40).IsRequired();
            entity.Property(item => item.NormalizedLocationCode).HasMaxLength(40).IsRequired();
            entity.Property(item => item.Rack).HasMaxLength(32).IsRequired();
            entity.Property(item => item.Shelf).HasMaxLength(32).IsRequired();
            entity.Property(item => item.Bin).HasMaxLength(32).IsRequired();
            entity.Property(item => item.Status).HasMaxLength(40).IsRequired();
            entity.Property(item => item.AssignedStaff).HasMaxLength(120).IsRequired();
            entity.Property(item => item.Version).IsConcurrencyToken();
            entity.HasIndex(item => new { item.WarehouseCode, item.NormalizedLocationCode }).IsUnique();
            entity
                .HasOne(item => item.Zone)
                .WithMany(zone => zone.ShelfLocations)
                .HasForeignKey(item => item.ZoneId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        builder.Entity<WarehouseStockItem>(entity =>
        {
            entity.HasKey(item => item.Id);
            entity.Property(item => item.WarehouseCode).HasMaxLength(32).IsRequired();
            entity.Property(item => item.Sku).HasMaxLength(64).IsRequired();
            entity.Property(item => item.NormalizedSku).HasMaxLength(64).IsRequired();
            entity.Property(item => item.Barcode).HasMaxLength(64).IsRequired();
            entity.Property(item => item.Name).HasMaxLength(200).IsRequired();
            entity.Property(item => item.Category).HasMaxLength(120).IsRequired();
            entity.Property(item => item.Supplier).HasMaxLength(160).IsRequired();
            entity.Property(item => item.Rack).HasMaxLength(32).IsRequired();
            entity.Property(item => item.Bin).HasMaxLength(32).IsRequired();
            entity.Property(item => item.BatchNumber).HasMaxLength(64).IsRequired();
            entity.Property(item => item.UnitPriceLkr).HasPrecision(18, 2);
            entity.Property(item => item.StaffStorageStatus).HasMaxLength(32).IsRequired();
            entity.Property(item => item.Version).IsConcurrencyToken();
            entity.ToTable(table =>
            {
                table.HasCheckConstraint("CK_WarehouseStockItems_StockQty_NonNegative", "\"StockQty\" >= 0");
                table.HasCheckConstraint("CK_WarehouseStockItems_ReorderLevel_NonNegative", "\"ReorderLevel\" >= 0");
            });
            entity.HasIndex(item => new { item.WarehouseCode, item.NormalizedSku }).IsUnique();
            entity.HasIndex(item => new { item.WarehouseCode, item.Barcode });
            entity
                .HasOne(item => item.Zone)
                .WithMany(zone => zone.StockItems)
                .HasForeignKey(item => item.ZoneId)
                .OnDelete(DeleteBehavior.Restrict);
            entity
                .HasOne(item => item.ShelfLocation)
                .WithMany(shelf => shelf.StockItems)
                .HasForeignKey(item => item.ShelfLocationId)
                .OnDelete(DeleteBehavior.SetNull);
        });

        builder.Entity<WarehouseAuditLog>(entity =>
        {
            entity.HasKey(item => item.Id);
            entity.Property(item => item.WarehouseCode).HasMaxLength(32).IsRequired();
            entity.Property(item => item.Type).HasMaxLength(32).IsRequired();
            entity.Property(item => item.Reference).HasMaxLength(64).IsRequired();
            entity.Property(item => item.Detail).HasMaxLength(500).IsRequired();
            entity.Property(item => item.Actor).HasMaxLength(120).IsRequired();
            entity.Property(item => item.Location).HasMaxLength(160).IsRequired();
            entity.HasIndex(item => new { item.WarehouseCode, item.CreatedAtUtc });
        });
    }
}
