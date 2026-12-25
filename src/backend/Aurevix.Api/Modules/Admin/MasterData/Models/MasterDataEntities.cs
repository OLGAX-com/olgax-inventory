namespace Aurevix.Api.Modules.Admin.MasterData;

public sealed class Location
{
    public Guid Id { get; set; }
    public string Code { get; set; } = "";
    public string NormalizedCode { get; set; } = "";
    public string Name { get; set; } = "";
    public string NormalizedName { get; set; } = "";
    public string Type { get; set; } = "";
    public string Status { get; set; } = "Planned";
    public Guid? ParentLocationId { get; set; }
    public string Address { get; set; } = "";
    public string Description { get; set; } = "";
    public int Version { get; set; } = 1;
    public Location? Parent { get; set; }
    public ICollection<Location> Children { get; set; } = new List<Location>();
}

public sealed class LocationCodeCounter
{
    public string Type { get; set; } = "";
    public int NextValue { get; set; }
    public int Version { get; set; }
}

/// <summary>The fields that a category, a brand and a unit share, so one endpoint can manage all three.</summary>
public interface ICatalogReference
{
    Guid Id { get; set; }
    string Name { get; set; }
    string NormalizedName { get; set; }
    string Code { get; set; }
    string NormalizedCode { get; set; }
    string Description { get; set; }
    string Status { get; set; }
    int Version { get; set; }
}

public sealed class Category : ICatalogReference
{
    public Guid Id { get; set; }
    public string Name { get; set; } = "";
    public string NormalizedName { get; set; } = "";
    public string Code { get; set; } = "";
    public string NormalizedCode { get; set; } = "";
    public string Description { get; set; } = "";
    public string Status { get; set; } = "Active";
    public int Version { get; set; } = 1;
}

public sealed class Brand : ICatalogReference
{
    public Guid Id { get; set; }
    public string Name { get; set; } = "";
    public string NormalizedName { get; set; } = "";
    public string Code { get; set; } = "";
    public string NormalizedCode { get; set; } = "";
    public string Description { get; set; } = "";
    public string Status { get; set; } = "Active";
    public int Version { get; set; } = 1;
}

public sealed class Unit : ICatalogReference
{
    public Guid Id { get; set; }
    public string Name { get; set; } = "";
    public string NormalizedName { get; set; } = "";
    public string Code { get; set; } = "";
    public string NormalizedCode { get; set; } = "";
    public string Description { get; set; } = "";
    public string MeasurementType { get; set; } = "Count";
    public string Conversion { get; set; } = "";
    public string Status { get; set; } = "Active";
    public int Version { get; set; } = 1;
}

public sealed class Product
{
    public Guid Id { get; set; }
    public string Name { get; set; } = "";
    public Guid CategoryId { get; set; }
    public Guid? BrandId { get; set; }
    public Guid BaseUnitId { get; set; }
    public string Packaging { get; set; } = "";
    public string Status { get; set; } = "Active";
    public int Version { get; set; } = 1;
    public Category Category { get; set; } = null!;
    public Brand? Brand { get; set; }
    public Unit BaseUnit { get; set; } = null!;
    public ICollection<ProductVariant> Variants { get; set; } = new List<ProductVariant>();
}

public sealed class ProductVariant
{
    public Guid Id { get; set; }
    public Guid ProductId { get; set; }
    public string Size { get; set; } = "";
    public string NormalizedSize { get; set; } = "";
    public string Barcode { get; set; } = "";
}

/// <summary>One registry enforces normalized SKU uniqueness across base products and variants.</summary>
public sealed class ProductSku
{
    public Guid Id { get; set; }
    public Guid ProductId { get; set; }
    public Guid? VariantId { get; set; }
    public string Sku { get; set; } = "";
    public string NormalizedSku { get; set; } = "";
    public Product Product { get; set; } = null!;
}
