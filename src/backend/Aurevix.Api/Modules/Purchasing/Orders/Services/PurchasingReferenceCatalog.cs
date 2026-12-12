namespace Aurevix.Api.Modules.Purchasing.Orders;

public sealed record SupplierChoice(string Id, string Name, bool IsActive);
public sealed record WarehouseChoice(string Id, string Name, bool IsActive);
public sealed record ProductChoice(string Id, string Code, string Name, string Unit, bool IsActive);
public sealed record PurchasingReferenceChoices(
    IReadOnlyList<SupplierChoice> Suppliers,
    IReadOnlyList<WarehouseChoice> Warehouses,
    IReadOnlyList<ProductChoice> Products,
    bool IsDevelopmentSample);

public interface IPurchasingReferenceCatalog
{
    bool IsAvailable { get; }
    PurchasingReferenceChoices GetChoices();
    bool TryGetSupplier(string id, out SupplierChoice value);
    bool TryGetWarehouse(string id, out WarehouseChoice value);
    bool TryGetProduct(string id, out ProductChoice value);
}

/// <summary>Fictional P04 choices matching the Purchasing demo fixtures. Registered only in Development and Testing.</summary>
public sealed class DevelopmentPurchasingReferenceCatalog : IPurchasingReferenceCatalog
{
    private readonly PurchasingReferenceChoices choices = new(
        [
            new("sup-01", "Demo Serendib Pantry (Pvt) Ltd", true),
            new("sup-02", "Demo Ruhunu Essentials", true),
            new("sup-03", "Demo Kandurata Provisions", true),
        ],
        [
            new("wh-kelaniya", "Kelaniya Demo Warehouse", true),
            new("wh-galle", "Galle Demo Warehouse", true),
            new("wh-kandy", "Kandy Demo Warehouse", true),
        ],
        [
            new("prd-coffee", "SKU-C01", "Coffee Beans 1kg", "bag", true),
            new("prd-oil", "SKU-O02", "Cooking Oil 1L", "bottle", true),
            new("prd-rice", "SKU-R03", "White Rice 5kg", "bag", true),
            new("prd-cleaner", "SKU-CL04", "Cleaning Liquid 1L", "bottle", true),
            new("prd-tea", "SKU-T05", "Ceylon Tea 500g", "pack", true),
            new("prd-milk", "SKU-M06", "UHT Milk 1L", "carton", true),
            new("prd-soap", "SKU-S07", "Laundry Soap 120g", "bar", true),
            new("prd-flour", "SKU-F08", "Wheat Flour 1kg", "pack", true),
        ], true);

    public bool IsAvailable => true;
    public PurchasingReferenceChoices GetChoices() => choices;
    public bool TryGetSupplier(string id, out SupplierChoice value)
    {
        value = choices.Suppliers.FirstOrDefault(item => item.Id == id)!;
        return value is not null && value.IsActive;
    }
    public bool TryGetWarehouse(string id, out WarehouseChoice value)
    {
        value = choices.Warehouses.FirstOrDefault(item => item.Id == id)!;
        return value is not null && value.IsActive;
    }
    public bool TryGetProduct(string id, out ProductChoice value)
    {
        value = choices.Products.FirstOrDefault(item => item.Id == id)!;
        return value is not null && value.IsActive;
    }
}

/// <summary>No production supplier, warehouse, or product source has been approved yet.</summary>
public sealed class UnavailablePurchasingReferenceCatalog : IPurchasingReferenceCatalog
{
    public bool IsAvailable => false;
    public PurchasingReferenceChoices GetChoices() => new([], [], [], false);
    public bool TryGetSupplier(string id, out SupplierChoice value) { value = null!; return false; }
    public bool TryGetWarehouse(string id, out WarehouseChoice value) { value = null!; return false; }
    public bool TryGetProduct(string id, out ProductChoice value) { value = null!; return false; }
}
