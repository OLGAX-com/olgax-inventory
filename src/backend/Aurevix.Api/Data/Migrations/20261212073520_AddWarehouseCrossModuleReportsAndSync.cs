using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Aurevix.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddWarehouseCrossModuleReportsAndSync : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "BranchEntryGroupId",
                table: "WarehouseBranchRequests",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "BranchLocationId",
                table: "WarehouseBranchRequests",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "WarehouseGoodsReceipts",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    WarehouseCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    ReceiptCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    PurchaseOrderId = table.Column<Guid>(type: "uuid", nullable: true),
                    LinkedReference = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    SupplierName = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    ItemsSummary = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: false),
                    QuantitiesSummary = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    TotalReceivedQty = table.Column<int>(type: "integer", nullable: false),
                    ReceivedDateLabel = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    ReceivedBy = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    Status = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    ReceivedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseGoodsReceipts", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "WarehouseKpiRevisionRequests",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    WarehouseCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    KpiCode = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    KpiName = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    CurrentTarget = table.Column<decimal>(type: "numeric(18,2)", precision: 18, scale: 2, nullable: false),
                    RequestedTarget = table.Column<decimal>(type: "numeric(18,2)", precision: 18, scale: 2, nullable: false),
                    Reason = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    RequestedBy = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    Status = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseKpiRevisionRequests", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "WarehouseReplenishmentRequests",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    WarehouseCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    ReplenishmentCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    ItemsSummary = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: false),
                    QuantitiesSummary = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    DateLabel = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    PurchasingOfficer = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    Status = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Notes = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseReplenishmentRequests", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "WarehouseGoodsReceiptLines",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    GoodsReceiptId = table.Column<Guid>(type: "uuid", nullable: false),
                    Sku = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    ProductName = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    OrderedQty = table.Column<int>(type: "integer", nullable: false),
                    ReceivedQty = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseGoodsReceiptLines", x => x.Id);
                    table.ForeignKey(
                        name: "FK_WarehouseGoodsReceiptLines_WarehouseGoodsReceipts_GoodsRece~",
                        column: x => x.GoodsReceiptId,
                        principalTable: "WarehouseGoodsReceipts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseBranchRequests_BranchEntryGroupId",
                table: "WarehouseBranchRequests",
                column: "BranchEntryGroupId");

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseGoodsReceiptLines_GoodsReceiptId",
                table: "WarehouseGoodsReceiptLines",
                column: "GoodsReceiptId");

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseGoodsReceipts_WarehouseCode_ReceiptCode",
                table: "WarehouseGoodsReceipts",
                columns: new[] { "WarehouseCode", "ReceiptCode" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseReplenishmentRequests_WarehouseCode_ReplenishmentC~",
                table: "WarehouseReplenishmentRequests",
                columns: new[] { "WarehouseCode", "ReplenishmentCode" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "WarehouseGoodsReceiptLines");

            migrationBuilder.DropTable(
                name: "WarehouseKpiRevisionRequests");

            migrationBuilder.DropTable(
                name: "WarehouseReplenishmentRequests");

            migrationBuilder.DropTable(
                name: "WarehouseGoodsReceipts");

            migrationBuilder.DropIndex(
                name: "IX_WarehouseBranchRequests_BranchEntryGroupId",
                table: "WarehouseBranchRequests");

            migrationBuilder.DropColumn(
                name: "BranchEntryGroupId",
                table: "WarehouseBranchRequests");

            migrationBuilder.DropColumn(
                name: "BranchLocationId",
                table: "WarehouseBranchRequests");
        }
    }
}
