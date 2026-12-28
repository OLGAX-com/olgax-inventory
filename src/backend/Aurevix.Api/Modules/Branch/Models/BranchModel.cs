using System.ComponentModel.DataAnnotations;
using Aurevix.Api.Auth;
using Aurevix.Api.Modules.Admin.MasterData;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Branch;

public sealed class BranchMember
{
    [Key]
    public string UserId { get; set; } = "";
    public ApplicationUser User { get; set; } = null!;
    public Guid LocationId { get; set; }
    public Location Location { get; set; } = null!;
    public string? ProfileDetails { get; set; }
    public DateTime? NotificationsReadUtc { get; set; }
    public string Theme { get; set; } = "light";
}

public sealed class BranchStock
{
    public Guid LocationId { get; set; }
    public Guid ProductSkuId { get; set; }
    public ProductSku ProductSku { get; set; } = null!;
    public int Quantity { get; set; }
    public int Threshold { get; set; }

    [ConcurrencyCheck]
    public Guid Version { get; set; }
}

/// <summary>Append-only changes to one existing request line. Actor is the signed-in username at the time.</summary>
public sealed class BranchRequestEvent
{
    public long Id { get; set; }
    public Guid EntryId { get; set; }
    public DateTime OccurredUtc { get; set; } = DateTime.UtcNow;
    public required string Actor { get; set; }
    public required string Stage { get; set; }
    public int Quantity { get; set; }
    public string? Comment { get; set; }

    // The submission snapshot is independent of subsequent supply adjustments.
    public string? Title { get; set; }
    public DateOnly? RequiredOn { get; set; }
    public string? AdditionalNotes { get; set; }
    public string? WarehouseSku { get; set; }
}

public sealed class BranchEntry
{
    public Guid Id { get; set; }
    public Guid LocationId { get; set; }
    public string ActorId { get; set; } = "";
    public string? RecipientId { get; set; }
    public Guid? ProductSkuId { get; set; }

    [MaxLength(32)]
    public string Kind { get; set; } = "";

    [MaxLength(24), ConcurrencyCheck]
    public string Status { get; set; } = "";

    [MaxLength(1000)]
    public string Note { get; set; } = "";
    public int Quantity { get; set; }
    public DateTime CreatedUtc { get; set; }
    public Guid? RequestGroupId { get; set; }
    public Guid? DestinationId { get; set; }

    [MaxLength(10)]
    public string? Priority { get; set; }
    public string? ReviewedById { get; set; }
    public DateTime? ReviewedUtc { get; set; }
}

internal static class BranchModel
{
    internal static void Configure(ModelBuilder model)
    {
        model.Entity<BranchMember>().HasOne(x => x.Location).WithMany().OnDelete(DeleteBehavior.Restrict);
        model.Entity<BranchMember>().HasOne(x => x.User).WithOne().HasForeignKey<BranchMember>(x => x.UserId);
        var employment = model.Entity<BranchManagerEmployment>();
        employment.HasOne<BranchMember>().WithOne().HasForeignKey<BranchManagerEmployment>(x => x.UserId);
        employment
            .HasOne(x => x.Warehouse)
            .WithMany()
            .HasForeignKey(x => x.WarehouseId)
            .OnDelete(DeleteBehavior.Restrict);
        employment.ToTable("BranchManagerEmployment", table =>
        {
            table.HasCheckConstraint("CK_BranchManagerEmployment_Experience", "\"ExperienceMonths\" >= 0");
            table.HasCheckConstraint(
                "CK_BranchManagerEmployment_Salary",
                "(\"MonthlySalary\" IS NULL AND \"SalaryCurrency\" IS NULL) OR "
                    + "(\"MonthlySalary\" IS NOT NULL AND \"MonthlySalary\" >= 0 AND \"SalaryCurrency\" IS NOT NULL AND length(\"SalaryCurrency\") = 3)"
            );
        });
        var stock = model.Entity<BranchStock>();
        stock.HasKey(x => new { x.LocationId, x.ProductSkuId });
        stock.HasOne<Location>().WithMany().HasForeignKey(x => x.LocationId).OnDelete(DeleteBehavior.Restrict);
        stock.HasOne(x => x.ProductSku).WithMany().OnDelete(DeleteBehavior.Restrict);
        stock.ToTable("BranchStocks", t =>
            t.HasCheckConstraint("CK_BranchStock_Quantity", "\"Quantity\" >= 0 AND \"Threshold\" >= 0")
        );
        var history = model.Entity<BranchRequestEvent>();
        history.HasOne<BranchEntry>().WithMany().HasForeignKey(x => x.EntryId).OnDelete(DeleteBehavior.Restrict);
        history.HasIndex(x => new { x.EntryId, x.OccurredUtc });
        var entry = model.Entity<BranchEntry>();
        entry.HasOne<Location>().WithMany().HasForeignKey(x => x.DestinationId).OnDelete(DeleteBehavior.Restrict);
        entry.HasIndex(x => new { x.LocationId, x.CreatedUtc });
        entry.HasOne<Location>().WithMany().HasForeignKey(x => x.LocationId).OnDelete(DeleteBehavior.Restrict);
        entry.HasOne<ProductSku>().WithMany().HasForeignKey(x => x.ProductSkuId).OnDelete(DeleteBehavior.Restrict);
        entry.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.ActorId).OnDelete(DeleteBehavior.Restrict);
        entry.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.RecipientId).OnDelete(DeleteBehavior.Restrict);
        entry.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.ReviewedById).OnDelete(DeleteBehavior.Restrict);
    }
}
