using System.ComponentModel.DataAnnotations;
using Aurevix.Api.Auth;
using Aurevix.Api.Modules.Admin.MasterData;

namespace Aurevix.Api.Modules.Supplier;

public sealed class SupplierOffer
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string SupplierId { get; set; } = "";
    public ApplicationUser Supplier { get; set; } = null!;
    public Guid ProductSkuId { get; set; }
    public ProductSku ProductSku { get; set; } = null!;

    [MaxLength(3)]
    public string CurrencyCode { get; set; } = "LKR";
    public decimal UnitPrice { get; set; }
    public decimal? AvailableQuantity { get; set; }
    public DateTimeOffset? ValidUntilUtc { get; set; }

    [MaxLength(16)]
    public string Status { get; set; } = "Active";
    public int Version { get; set; } = 1;
    public DateTimeOffset CreatedAtUtc { get; set; }
    public DateTimeOffset UpdatedAtUtc { get; set; }
    public ICollection<SupplierOfferRevision> Revisions { get; set; } = new List<SupplierOfferRevision>();
}

public sealed class SupplierOfferRevision
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid SupplierOfferId { get; set; }
    public SupplierOffer Offer { get; set; } = null!;
    public int Revision { get; set; }
    public Guid ProductSkuId { get; set; }
    public string SkuSnapshot { get; set; } = "";
    public string ProductNameSnapshot { get; set; } = "";
    public string UnitNameSnapshot { get; set; } = "";

    [MaxLength(3)]
    public string CurrencyCode { get; set; } = "LKR";
    public decimal UnitPrice { get; set; }
    public decimal? AvailableQuantity { get; set; }
    public DateTimeOffset? ValidUntilUtc { get; set; }

    [MaxLength(16)]
    public string Status { get; set; } = "Active";
    public string ActorId { get; set; } = "";
    public ApplicationUser Actor { get; set; } = null!;
    public DateTimeOffset ChangedAtUtc { get; set; }
}
