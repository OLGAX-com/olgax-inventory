using Aurevix.Api.Auth;
using Aurevix.Api.Modules.Admin.MasterData;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Purchasing.Opportunities;

public sealed class LowStockOpportunity
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Reference { get; set; } = "";
    public Guid ProductSkuId { get; set; }
    public ProductSku ProductSku { get; set; } = null!;
    public string PurchasingManagerId { get; set; } = "";
    public ApplicationUser PurchasingManager { get; set; } = null!;
    public string SupplierId { get; set; } = "";
    public ApplicationUser Supplier { get; set; } = null!;
    public int RequiredQuantity { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; }
    public string Status { get; set; } = "Active";
    public int Version { get; set; } = 1;
}

public sealed record LowStockOpportunityView(
    Guid Id,
    string Reference,
    Guid ProductSkuId,
    Guid? VariantId,
    string Sku,
    string ProductName,
    string UnitName,
    string PurchasingManagerId,
    string SupplierId,
    string SupplierName,
    int RequiredQuantity,
    DateTimeOffset CreatedAtUtc,
    string Status,
    int Version
);

public sealed record LowStockSupplierChoice(string SupplierId, string SupplierName);

public sealed record SupplierLowStockOpportunityView(
    Guid Id,
    string Reference,
    Guid ProductSkuId,
    Guid? VariantId,
    string Sku,
    string ProductName,
    string UnitName,
    int RequiredQuantity,
    DateTimeOffset CreatedAtUtc,
    string Status
);

public sealed record ShareLowStockOpportunityInput(Guid ProductSkuId, string SupplierId, int RequiredQuantity);

internal static class LowStockOpportunityModel
{
    public static void Configure(ModelBuilder model)
    {
        var opportunity = model.Entity<LowStockOpportunity>();
        opportunity.Property(x => x.Reference).HasMaxLength(40).IsRequired();
        opportunity.Property(x => x.PurchasingManagerId).HasMaxLength(128).IsRequired();
        opportunity.Property(x => x.SupplierId).HasMaxLength(128).IsRequired();
        opportunity.Property(x => x.Status).HasMaxLength(16).IsRequired();
        opportunity.Property(x => x.Version).IsConcurrencyToken();
        opportunity.HasIndex(x => x.Reference).IsUnique();
        opportunity.HasIndex(x => new { x.ProductSkuId, x.SupplierId }).IsUnique().HasFilter("\"Status\" = 'Active'");
        opportunity.HasIndex(x => new
        {
            x.PurchasingManagerId,
            x.Status,
            x.CreatedAtUtc,
        });
        opportunity.HasIndex(x => new
        {
            x.SupplierId,
            x.Status,
            x.CreatedAtUtc,
        });
        opportunity
            .HasOne(x => x.ProductSku)
            .WithMany()
            .HasForeignKey(x => x.ProductSkuId)
            .OnDelete(DeleteBehavior.Restrict);
        opportunity
            .HasOne(x => x.PurchasingManager)
            .WithMany()
            .HasForeignKey(x => x.PurchasingManagerId)
            .OnDelete(DeleteBehavior.Restrict);
        opportunity
            .HasOne(x => x.Supplier)
            .WithMany()
            .HasForeignKey(x => x.SupplierId)
            .OnDelete(DeleteBehavior.Restrict);
        opportunity.ToTable(table =>
        {
            table.HasCheckConstraint("CK_LowStockOpportunities_RequiredQuantity", "\"RequiredQuantity\" > 0");
            table.HasCheckConstraint("CK_LowStockOpportunities_Status", "\"Status\" IN ('Active', 'Withdrawn')");
            table.HasCheckConstraint("CK_LowStockOpportunities_Version", "\"Version\" > 0");
        });
    }
}
