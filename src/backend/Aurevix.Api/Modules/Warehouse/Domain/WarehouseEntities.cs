namespace Aurevix.Api.Modules.Warehouse.Domain;

public sealed class WarehouseZone
{
    public Guid Id { get; set; }
    public string WarehouseCode { get; set; } = WarehouseCodes.Central;
    public string Code { get; set; } = string.Empty;
    public string NormalizedCode { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public string Emoji { get; set; } = "📦";
    public int TotalCapacity { get; set; }
    public int OccupiedPallets { get; set; }
    public string Temperature { get; set; } = string.Empty;
    public string Aisles { get; set; } = string.Empty;
    public string AssignedStaff { get; set; } = string.Empty;
    public string Status { get; set; } = "Normal";
    public string Description { get; set; } = string.Empty;
    public int SortOrder { get; set; }
    public int Version { get; set; } = 1;

    public ICollection<WarehouseShelfLocation> ShelfLocations { get; set; } = new List<WarehouseShelfLocation>();
    public ICollection<WarehouseStockItem> StockItems { get; set; } = new List<WarehouseStockItem>();
}

public sealed class WarehouseShelfLocation
{
    public Guid Id { get; set; }
    public string WarehouseCode { get; set; } = WarehouseCodes.Central;
    public string LocationCode { get; set; } = string.Empty;
    public string NormalizedLocationCode { get; set; } = string.Empty;
    public Guid ZoneId { get; set; }
    public string Rack { get; set; } = string.Empty;
    public string Shelf { get; set; } = string.Empty;
    public string Bin { get; set; } = string.Empty;
    public string Status { get; set; } = "Available";
    public string AssignedStaff { get; set; } = string.Empty;
    public int Version { get; set; } = 1;

    public WarehouseZone Zone { get; set; } = null!;
    public ICollection<WarehouseStockItem> StockItems { get; set; } = new List<WarehouseStockItem>();
}

public sealed class WarehouseStockItem
{
    public Guid Id { get; set; }
    public string WarehouseCode { get; set; } = WarehouseCodes.Central;
    public string Sku { get; set; } = string.Empty;
    public string NormalizedSku { get; set; } = string.Empty;
    public string Barcode { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public string Supplier { get; set; } = string.Empty;
    public Guid ZoneId { get; set; }
    public Guid? ShelfLocationId { get; set; }
    public string Rack { get; set; } = string.Empty;
    public string Bin { get; set; } = string.Empty;
    public int StockQty { get; set; }
    public int ReorderLevel { get; set; }
    public string BatchNumber { get; set; } = string.Empty;
    public DateOnly? ExpiryDate { get; set; }
    public decimal UnitPriceLkr { get; set; }
    public bool IsQuarantined { get; set; }
    public string StaffStorageStatus { get; set; } = "Stored";
    public Guid? MasterProductId { get; set; }
    public Guid? MasterProductSkuId { get; set; }
    public DateTimeOffset UpdatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public int Version { get; set; } = 1;

    public WarehouseZone Zone { get; set; } = null!;
    public WarehouseShelfLocation? ShelfLocation { get; set; }
}

public sealed class WarehouseAuditLog
{
    public Guid Id { get; set; }
    public string WarehouseCode { get; set; } = WarehouseCodes.Central;
    public string Type { get; set; } = string.Empty;
    public string Reference { get; set; } = string.Empty;
    public string Detail { get; set; } = string.Empty;
    public string Actor { get; set; } = string.Empty;
    public string Location { get; set; } = string.Empty;
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}
