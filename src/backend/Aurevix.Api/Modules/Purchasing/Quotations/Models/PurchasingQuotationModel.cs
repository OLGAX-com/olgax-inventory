using Aurevix.Api.Auth;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Purchasing.Quotations;

/// <summary>Tables of supplier quotations and their history.</summary>
internal static class PurchasingQuotationModel
{
    internal static void Configure(ModelBuilder builder)
    {
        builder.Entity<PurchasingQuotation>(entity =>
        {
            entity.HasKey(item => item.Id);
            entity.Property(item => item.Reference).HasMaxLength(24).IsRequired();
            entity.HasIndex(item => item.Reference).IsUnique();
            entity.Property(item => item.SupplierExternalId).HasMaxLength(128).IsRequired();
            entity.Property(item => item.SupplierNameSnapshot).HasMaxLength(160).IsRequired();
            entity.Property(item => item.ExternalQuotationReference).HasMaxLength(128);
            entity.Property(item => item.CurrencyCode).HasMaxLength(3).IsRequired();
            entity.Property(item => item.Notes).HasMaxLength(2000);
            entity.Property(item => item.CreatedByUserId).HasMaxLength(450).IsRequired();
            entity.Property(item => item.CreatedAtUtc).IsRequired();
            entity.Property(item => item.UpdatedAtUtc).IsRequired();
            entity.Property(item => item.Revision).IsConcurrencyToken();
            entity.HasIndex(item => new { item.CreatedByUserId, item.UpdatedAtUtc });
            entity.HasIndex(item => item.SupplierExternalId);
            entity
                .HasOne<ApplicationUser>()
                .WithMany()
                .HasForeignKey(item => item.CreatedByUserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        builder.Entity<PurchasingQuotationLine>(entity =>
        {
            entity.HasKey(line => line.Id);
            entity.Property(line => line.ProductExternalId).HasMaxLength(128).IsRequired();
            entity.Property(line => line.ProductCodeSnapshot).HasMaxLength(64).IsRequired();
            entity.Property(line => line.ProductNameSnapshot).HasMaxLength(160).IsRequired();
            entity.Property(line => line.UnitSnapshot).HasMaxLength(64).IsRequired();
            entity.Property(line => line.QuotedQuantity).HasPrecision(18, 3);
            entity.Property(line => line.UnitPrice).HasPrecision(18, 4);
            entity.Property(line => line.AvailableQuantity).HasPrecision(18, 3);
            entity.ToTable(table =>
            {
                table.HasCheckConstraint(
                    "CK_PurchasingQuotationLines_QuotedQuantity_Positive",
                    "\"QuotedQuantity\" > 0"
                );
                table.HasCheckConstraint("CK_PurchasingQuotationLines_UnitPrice_NonNegative", "\"UnitPrice\" >= 0");
                table.HasCheckConstraint(
                    "CK_PurchasingQuotationLines_AvailableQuantity_NonNegative",
                    "\"AvailableQuantity\" IS NULL OR \"AvailableQuantity\" >= 0"
                );
            });
            entity.HasIndex(line => new { line.PurchasingQuotationId, line.LineNumber }).IsUnique();
            entity.HasIndex(line => new { line.ProductExternalId, line.UnitSnapshot });
            entity
                .HasOne(line => line.Quotation)
                .WithMany(item => item.Lines)
                .HasForeignKey(line => line.PurchasingQuotationId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<PurchasingQuotationHistory>(entity =>
        {
            entity.HasKey(item => item.Id);
            entity.Property(item => item.SupplierExternalId).HasMaxLength(128).IsRequired();
            entity.Property(item => item.SupplierNameSnapshot).HasMaxLength(160).IsRequired();
            entity.Property(item => item.ExternalQuotationReference).HasMaxLength(128);
            entity.Property(item => item.CurrencyCode).HasMaxLength(3).IsRequired();
            entity.Property(item => item.Notes).HasMaxLength(2000);
            entity.Property(item => item.ChangedByUserId).HasMaxLength(450).IsRequired();
            entity.Property(item => item.ChangedByUsernameSnapshot).HasMaxLength(256).IsRequired();
            entity.HasIndex(item => new { item.PurchasingQuotationId, item.Revision }).IsUnique();
            entity
                .HasOne(item => item.Quotation)
                .WithMany()
                .HasForeignKey(item => item.PurchasingQuotationId)
                .OnDelete(DeleteBehavior.Restrict);
            entity
                .HasOne<ApplicationUser>()
                .WithMany()
                .HasForeignKey(item => item.ChangedByUserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        builder.Entity<PurchasingQuotationHistoryLine>(entity =>
        {
            entity.HasKey(line => line.Id);
            entity.Property(line => line.ProductExternalId).HasMaxLength(128).IsRequired();
            entity.Property(line => line.ProductCodeSnapshot).HasMaxLength(64).IsRequired();
            entity.Property(line => line.ProductNameSnapshot).HasMaxLength(160).IsRequired();
            entity.Property(line => line.UnitSnapshot).HasMaxLength(64).IsRequired();
            entity.Property(line => line.QuotedQuantity).HasPrecision(18, 3);
            entity.Property(line => line.UnitPrice).HasPrecision(18, 4);
            entity.Property(line => line.AvailableQuantity).HasPrecision(18, 3);
            entity.ToTable(table =>
            {
                table.HasCheckConstraint(
                    "CK_PurchasingQuotationHistoryLines_QuotedQuantity_Positive",
                    "\"QuotedQuantity\" > 0"
                );
                table.HasCheckConstraint(
                    "CK_PurchasingQuotationHistoryLines_UnitPrice_NonNegative",
                    "\"UnitPrice\" >= 0"
                );
                table.HasCheckConstraint(
                    "CK_PurchasingQuotationHistoryLines_AvailableQuantity_NonNegative",
                    "\"AvailableQuantity\" IS NULL OR \"AvailableQuantity\" >= 0"
                );
            });
            entity.HasIndex(line => new { line.PurchasingQuotationHistoryId, line.LineNumber }).IsUnique();
            entity
                .HasOne(line => line.History)
                .WithMany(item => item.Lines)
                .HasForeignKey(line => line.PurchasingQuotationHistoryId)
                .OnDelete(DeleteBehavior.Cascade);
        });
    }
}
