using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Aurevix.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddWarehouseSupplyAdjustmentsAndSopChecklist : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "WarehouseSopChecklistItems",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    WarehouseCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Code = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Title = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Description = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    IsChecked = table.Column<bool>(type: "boolean", nullable: false),
                    UpdatedBy = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    SortOrder = table.Column<int>(type: "integer", nullable: false),
                    UpdatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseSopChecklistItems", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "WarehouseSupplyAdjustmentRequests",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    WarehouseCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    RequestCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    ProductSummary = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    CurrentQtyLabel = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    RequestedQtyLabel = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    DeliveryFrequency = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    EffectiveDate = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    Reason = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    RequestedBy = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    Status = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseSupplyAdjustmentRequests", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseSopChecklistItems_WarehouseCode_Code",
                table: "WarehouseSopChecklistItems",
                columns: new[] { "WarehouseCode", "Code" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseSupplyAdjustmentRequests_WarehouseCode_RequestCode",
                table: "WarehouseSupplyAdjustmentRequests",
                columns: new[] { "WarehouseCode", "RequestCode" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "WarehouseSopChecklistItems");

            migrationBuilder.DropTable(
                name: "WarehouseSupplyAdjustmentRequests");
        }
    }
}
