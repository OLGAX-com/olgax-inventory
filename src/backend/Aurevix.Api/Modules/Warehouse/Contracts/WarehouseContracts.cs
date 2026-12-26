using System.ComponentModel.DataAnnotations;

namespace Aurevix.Api.Modules.Warehouse.Contracts;

public sealed record WarehouseZoneDto(
    Guid Id,
    string Code,
    string Name,
    string Category,
    string Emoji,
    int TotalCapacity,
    int OccupiedPallets,
    int CapacityPercent,
    string Temperature,
    string Aisles,
    string AssignedStaff,
    string Status,
    string Description,
    int TotalShelves,
    int OccupiedShelves,
    int AvailableShelves,
    int Version);

public sealed record WarehouseShelfLocationDto(
    Guid Id,
    string LocationCode,
    Guid ZoneId,
    string ZoneCode,
    string ZoneName,
    string ZoneCategory,
    string Rack,
    string Shelf,
    string Bin,
    string Status,
    string AssignedStaff,
    string AssignedProductSummary,
    string AssignedSkuSummary,
    int Version,
    string? AssignedProductName = null,
    string? AssignedProductSku = null,
    int AssignedProductQty = 0,
    DateTimeOffset? AssignedAtUtc = null,
    string? AssignedProductExpiry = null,
    string? AssignedProductUnitPrice = null,
    string? AssignedProductSupplier = null,
    string? AssignedProductBarcode = null,
    IReadOnlyList<WarehouseStockEntryDto>? RecentEntries = null);

public sealed record WarehouseStockItemDto(
    Guid Id,
    string Sku,
    string Barcode,
    string Name,
    string Category,
    string Supplier,
    Guid ZoneId,
    string ZoneCode,
    string ZoneName,
    string ZoneEmoji,
    Guid? ShelfLocationId,
    string Rack,
    string Bin,
    int StockQty,
    int ReorderLevel,
    string BatchNumber,
    string ExpiryDate,
    decimal UnitPriceLkr,
    string UnitPriceFormatted,
    string ManagerStatus,
    string StaffStorageStatus,
    DateTimeOffset UpdatedAtUtc,
    int Version);

public sealed record WarehouseAuditLogDto(
    Guid Id,
    string Type,
    string Reference,
    string Detail,
    string Actor,
    string Location,
    DateTimeOffset CreatedAtUtc,
    string? EventCode = null,
    string? ActorName = null);

public sealed record WarehouseSummaryDto(
    int TotalSkus,
    int InStockCount,
    int LowStockCount,
    int OutOfStockCount,
    int TotalUnits,
    int TotalShelves,
    int OccupiedShelves,
    int AvailableShelves,
    int ActiveZones);

public sealed record WarehouseOverviewDto(
    WarehouseSummaryDto Summary,
    IReadOnlyList<WarehouseZoneDto> Zones,
    IReadOnlyList<WarehouseShelfLocationDto> ShelfLocations,
    IReadOnlyList<WarehouseStockItemDto> Inventory,
    IReadOnlyList<WarehouseAuditLogDto> RecentLogs,
    IReadOnlyList<WarehouseAssigneeDto>? LocationStaff = null);

public sealed class CreateShelfLocationRequest
{
    [Required]
    [MaxLength(40)]
    public string LocationCode { get; set; } = string.Empty;

    [Required]
    [MaxLength(32)]
    public string ZoneCode { get; set; } = string.Empty;

    [Required]
    [MaxLength(32)]
    public string Rack { get; set; } = string.Empty;

    [Required]
    [MaxLength(32)]
    public string Shelf { get; set; } = string.Empty;

    [MaxLength(32)]
    public string? Bin { get; set; }

    [Required]
    [MaxLength(120)]
    public string AssignedStaff { get; set; } = string.Empty;
}

public sealed class CreateZoneWithLocationsRequest
{
    [MaxLength(16)]
    public string? ZoneLetter { get; set; }

    [Required]
    [MaxLength(120)]
    public string ZoneName { get; set; } = string.Empty;

    [MaxLength(120)]
    public string? Category { get; set; }

    [Range(1, 20)]
    public int TotalRacks { get; set; } = 7;

    [Range(1, 10)]
    public int ShelvesPerRack { get; set; } = 3;

    [MaxLength(64)]
    public string? Temperature { get; set; }

    [Required]
    [MaxLength(120)]
    public string AssignedStaff { get; set; } = string.Empty;
}

public sealed class UpdateShelfLocationRequest
{
    [Required]
    [MaxLength(40)]
    public string Status { get; set; } = "Available";

    [Required]
    [MaxLength(120)]
    public string AssignedStaff { get; set; } = string.Empty;

    [Range(1, int.MaxValue)]
    public int Version { get; set; }
}

public sealed class UpdateWarehouseStockRequest
{
    [Range(0, 1_000_000)]
    public int StockQty { get; set; }

    [MaxLength(32)]
    public string? Bin { get; set; }

    [MaxLength(32)]
    public string? Rack { get; set; }

    [MaxLength(32)]
    public string? ZoneCode { get; set; }

    [MaxLength(32)]
    public string? StaffStorageStatus { get; set; }

    public bool? IsQuarantined { get; set; }

    [MaxLength(200)]
    public string? Reason { get; set; }

    [MaxLength(32)]
    public string? ExpiryDate { get; set; }

    [MaxLength(120)]
    public string? Category { get; set; }

    [Range(0, 1_000_000)]
    public decimal? UnitPriceLkr { get; set; }

    [MaxLength(120)]
    public string? BrandName { get; set; }

    [MaxLength(160)]
    public string? Manufacturer { get; set; }

    [MaxLength(64)]
    public string? NetWeight { get; set; }

    [MaxLength(120)]
    public string? Variant { get; set; }

    [MaxLength(120)]
    public string? CountryOfRegistration { get; set; }

    [MaxLength(120)]
    public string? Department { get; set; }

    [MaxLength(64)]
    public string? BatchNumber { get; set; }

    [Range(1, int.MaxValue)]
    public int? Version { get; set; }
}

public sealed class UpdateReorderLevelRequest
{
    [Range(0, 1_000_000)]
    public int ReorderLevel { get; set; }

    [Range(1, int.MaxValue)]
    public int? Version { get; set; }
}

public sealed record WarehouseStockEntryDto(
    Guid Id,
    string Sku,
    string Barcode,
    string ProductName,
    string EntryType,
    int AddedQty,
    int StockBefore,
    int StockAfter,
    decimal UnitPriceLkr,
    string UnitPriceFormatted,
    decimal TotalPriceLkr,
    string TotalPriceFormatted,
    string ExpiryDate,
    string ZoneCode,
    string LocationSummary,
    string Actor,
    string Notes,
    DateTimeOffset RecordedAtUtc,
    string? BrandName = null,
    string? Manufacturer = null,
    string? NetWeight = null,
    string? Variant = null,
    string? CountryOfRegistration = null,
    string? Department = null,
    string? BatchNumber = null);

public sealed class CreateScannedStockItemRequest
{
    [Required]
    [MaxLength(64)]
    public string Sku { get; set; } = string.Empty;

    [Required]
    [MaxLength(64)]
    public string Barcode { get; set; } = string.Empty;

    [Required]
    [MaxLength(200)]
    public string Name { get; set; } = string.Empty;

    [MaxLength(120)]
    public string? Category { get; set; }

    [MaxLength(160)]
    public string? Supplier { get; set; }

    [Required]
    [MaxLength(32)]
    public string ZoneCode { get; set; } = string.Empty;

    [MaxLength(40)]
    public string? LocationCode { get; set; }

    [Range(0, 1_000_000)]
    public int StockQty { get; set; }

    [Range(0, 1_000_000)]
    public int ReorderLevel { get; set; } = 25;

    [MaxLength(64)]
    public string? BatchNumber { get; set; }

    [MaxLength(32)]
    public string? ExpiryDate { get; set; }

    [Range(0, 10_000_000)]
    public decimal UnitPriceLkr { get; set; }

    [MaxLength(120)]
    public string? BrandName { get; set; }

    [MaxLength(160)]
    public string? Manufacturer { get; set; }

    [MaxLength(64)]
    public string? NetWeight { get; set; }

    [MaxLength(120)]
    public string? Variant { get; set; }

    [MaxLength(120)]
    public string? CountryOfRegistration { get; set; }

    [MaxLength(120)]
    public string? Department { get; set; }
}
