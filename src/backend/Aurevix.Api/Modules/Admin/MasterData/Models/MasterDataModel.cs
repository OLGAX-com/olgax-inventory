using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Aurevix.Api.Modules.Admin.MasterData;

/// <summary>Tables of locations, products and catalog references.</summary>
internal static class MasterDataModel
{
    internal static void Configure(ModelBuilder builder)
    {
        builder.Entity<Location>(entity =>
        {
            entity.HasKey(item => item.Id);
            entity.Property(item => item.Code).HasMaxLength(32).IsRequired();
            entity.Property(item => item.NormalizedCode).HasMaxLength(32).IsRequired();
            entity.Property(item => item.Name).HasMaxLength(120).IsRequired();
            entity.Property(item => item.NormalizedName).HasMaxLength(120).IsRequired();
            entity.Property(item => item.Type).HasMaxLength(16).IsRequired();
            entity.Property(item => item.Status).HasMaxLength(16).IsRequired();
            entity.Property(item => item.Address).HasMaxLength(300).IsRequired();
            entity.Property(item => item.Description).HasMaxLength(500).IsRequired();
            entity.Property(item => item.Version).IsConcurrencyToken();
            entity.HasIndex(item => item.NormalizedCode).IsUnique();
            entity.HasIndex(item => item.NormalizedName).IsUnique();
            entity
                .HasOne(item => item.Parent)
                .WithMany(item => item.Children)
                .HasForeignKey(item => item.ParentLocationId)
                .OnDelete(DeleteBehavior.Restrict);
        });
        builder.Entity<LocationCodeCounter>(entity =>
        {
            entity.HasKey(item => item.Type);
            entity.Property(item => item.Type).HasMaxLength(16);
            entity.Property(item => item.Version).IsConcurrencyToken();
            entity.HasData(
                new LocationCodeCounter
                {
                    Type = "Branch",
                    NextValue = 1,
                    Version = 1,
                },
                new LocationCodeCounter
                {
                    Type = "Warehouse",
                    NextValue = 1,
                    Version = 1,
                },
                new LocationCodeCounter
                {
                    Type = "Storage",
                    NextValue = 1,
                    Version = 1,
                }
            );
        });
        ConfigureReference(builder.Entity<Category>());
        ConfigureReference(builder.Entity<Brand>());
        builder.Entity<Unit>(entity =>
        {
            ConfigureReference(entity);
            entity.Property(item => item.MeasurementType).HasMaxLength(16).IsRequired();
            entity.Property(item => item.Conversion).HasMaxLength(160).IsRequired();
        });
        builder.Entity<Product>(entity =>
        {
            entity.HasKey(item => item.Id);
            entity.Property(item => item.Name).HasMaxLength(160).IsRequired();
            entity.Property(item => item.Packaging).HasMaxLength(120).IsRequired();
            entity.Property(item => item.Status).HasMaxLength(16).IsRequired();
            entity.Property(item => item.Version).IsConcurrencyToken();
            entity
                .HasOne(item => item.Category)
                .WithMany()
                .HasForeignKey(item => item.CategoryId)
                .OnDelete(DeleteBehavior.Restrict);
            entity
                .HasOne(item => item.Brand)
                .WithMany()
                .HasForeignKey(item => item.BrandId)
                .OnDelete(DeleteBehavior.Restrict);
            entity
                .HasOne(item => item.BaseUnit)
                .WithMany()
                .HasForeignKey(item => item.BaseUnitId)
                .OnDelete(DeleteBehavior.Restrict);
        });
        builder.Entity<ProductVariant>(entity =>
        {
            entity.HasKey(item => item.Id);
            entity.Property(item => item.Size).HasMaxLength(80).IsRequired();
            entity.Property(item => item.NormalizedSize).HasMaxLength(80).IsRequired();
            entity.Property(item => item.Barcode).HasMaxLength(80).IsRequired();
            entity.HasIndex(item => new { item.ProductId, item.NormalizedSize }).IsUnique();
            entity.HasAlternateKey(item => new { item.Id, item.ProductId });
            entity
                .HasOne<Product>()
                .WithMany(item => item.Variants)
                .HasForeignKey(item => item.ProductId)
                .OnDelete(DeleteBehavior.Cascade);
        });
        builder.Entity<ProductSku>(entity =>
        {
            entity.HasKey(item => item.Id);
            entity.Property(item => item.Sku).HasMaxLength(64).IsRequired();
            entity.Property(item => item.NormalizedSku).HasMaxLength(64).IsRequired();
            entity.HasIndex(item => item.NormalizedSku).IsUnique();
            entity.HasIndex(item => item.ProductId).IsUnique().HasFilter("\"VariantId\" IS NULL");
            entity.HasIndex(item => item.VariantId).IsUnique().HasFilter("\"VariantId\" IS NOT NULL");
            entity
                .HasOne(item => item.Product)
                .WithMany()
                .HasForeignKey(item => item.ProductId)
                .OnDelete(DeleteBehavior.Cascade);
            entity
                .HasOne<ProductVariant>()
                .WithMany()
                .HasForeignKey(item => new { item.VariantId, item.ProductId })
                .HasPrincipalKey(item => new { item.Id, item.ProductId })
                .OnDelete(DeleteBehavior.Cascade);
        });
    }

    private static void ConfigureReference<T>(EntityTypeBuilder<T> entity)
        where T : class, ICatalogReference
    {
        entity.HasKey(item => item.Id);
        entity.Property(item => item.Name).HasMaxLength(120).IsRequired();
        entity.Property(item => item.NormalizedName).HasMaxLength(120).IsRequired();
        entity.Property(item => item.Code).HasMaxLength(32).IsRequired();
        entity.Property(item => item.NormalizedCode).HasMaxLength(32).IsRequired();
        entity.Property(item => item.Description).HasMaxLength(500).IsRequired();
        entity.Property(item => item.Status).HasMaxLength(16).IsRequired();
        entity.Property(item => item.Version).IsConcurrencyToken();
        entity.HasIndex(item => item.NormalizedName).IsUnique();
        entity.HasIndex(item => item.NormalizedCode).IsUnique();
    }
}
