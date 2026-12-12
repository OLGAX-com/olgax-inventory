using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Aurevix.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class WarehouseCoreInventoryAndLocations : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "WarehouseAuditLogs",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    WarehouseCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Type = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Reference = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    Detail = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    Actor = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    Location = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseAuditLogs", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "WarehouseZones",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    WarehouseCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Code = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    NormalizedCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Name = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    Category = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    Emoji = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    TotalCapacity = table.Column<int>(type: "integer", nullable: false),
                    OccupiedPallets = table.Column<int>(type: "integer", nullable: false),
                    Temperature = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    Aisles = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    AssignedStaff = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    Status = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Description = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    SortOrder = table.Column<int>(type: "integer", nullable: false),
                    Version = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseZones", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "WarehouseShelfLocations",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    WarehouseCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    LocationCode = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    NormalizedLocationCode = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    ZoneId = table.Column<Guid>(type: "uuid", nullable: false),
                    Rack = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Shelf = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Bin = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Status = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    AssignedStaff = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    Version = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseShelfLocations", x => x.Id);
                    table.ForeignKey(
                        name: "FK_WarehouseShelfLocations_WarehouseZones_ZoneId",
                        column: x => x.ZoneId,
                        principalTable: "WarehouseZones",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "WarehouseStockItems",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    WarehouseCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Sku = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    NormalizedSku = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    Barcode = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    Name = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Category = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    Supplier = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    ZoneId = table.Column<Guid>(type: "uuid", nullable: false),
                    ShelfLocationId = table.Column<Guid>(type: "uuid", nullable: true),
                    Rack = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Bin = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    StockQty = table.Column<int>(type: "integer", nullable: false),
                    ReorderLevel = table.Column<int>(type: "integer", nullable: false),
                    BatchNumber = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    ExpiryDate = table.Column<DateOnly>(type: "date", nullable: true),
                    UnitPriceLkr = table.Column<decimal>(type: "numeric(18,2)", precision: 18, scale: 2, nullable: false),
                    IsQuarantined = table.Column<bool>(type: "boolean", nullable: false),
                    StaffStorageStatus = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    MasterProductId = table.Column<Guid>(type: "uuid", nullable: true),
                    MasterProductSkuId = table.Column<Guid>(type: "uuid", nullable: true),
                    UpdatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    Version = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseStockItems", x => x.Id);
                    table.CheckConstraint("CK_WarehouseStockItems_ReorderLevel_NonNegative", "\"ReorderLevel\" >= 0");
                    table.CheckConstraint("CK_WarehouseStockItems_StockQty_NonNegative", "\"StockQty\" >= 0");
                    table.ForeignKey(
                        name: "FK_WarehouseStockItems_WarehouseShelfLocations_ShelfLocationId",
                        column: x => x.ShelfLocationId,
                        principalTable: "WarehouseShelfLocations",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_WarehouseStockItems_WarehouseZones_ZoneId",
                        column: x => x.ZoneId,
                        principalTable: "WarehouseZones",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseAuditLogs_WarehouseCode_CreatedAtUtc",
                table: "WarehouseAuditLogs",
                columns: new[] { "WarehouseCode", "CreatedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseShelfLocations_WarehouseCode_NormalizedLocationCode",
                table: "WarehouseShelfLocations",
                columns: new[] { "WarehouseCode", "NormalizedLocationCode" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseShelfLocations_ZoneId",
                table: "WarehouseShelfLocations",
                column: "ZoneId");

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseStockItems_ShelfLocationId",
                table: "WarehouseStockItems",
                column: "ShelfLocationId");

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseStockItems_WarehouseCode_Barcode",
                table: "WarehouseStockItems",
                columns: new[] { "WarehouseCode", "Barcode" });

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseStockItems_WarehouseCode_NormalizedSku",
                table: "WarehouseStockItems",
                columns: new[] { "WarehouseCode", "NormalizedSku" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseStockItems_ZoneId",
                table: "WarehouseStockItems",
                column: "ZoneId");

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseZones_WarehouseCode_NormalizedCode",
                table: "WarehouseZones",
                columns: new[] { "WarehouseCode", "NormalizedCode" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseZones_WarehouseCode_SortOrder",
                table: "WarehouseZones",
                columns: new[] { "WarehouseCode", "SortOrder" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "WarehouseAuditLogs");

            migrationBuilder.DropTable(
                name: "WarehouseStockItems");

            migrationBuilder.DropTable(
                name: "WarehouseShelfLocations");

            migrationBuilder.DropTable(
                name: "WarehouseZones");
        }
    }
}
