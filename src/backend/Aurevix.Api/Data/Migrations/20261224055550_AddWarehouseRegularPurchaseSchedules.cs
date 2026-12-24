using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Aurevix.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddWarehouseRegularPurchaseSchedules : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "WarehouseRegularPurchaseSchedules",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    WarehouseCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    ScheduleCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    ItemSku = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    ItemName = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Quantity = table.Column<decimal>(type: "numeric(18,2)", precision: 18, scale: 2, nullable: false),
                    Unit = table.Column<string>(type: "character varying(24)", maxLength: 24, nullable: false),
                    FrequencyDays = table.Column<int>(type: "integer", nullable: false),
                    LastDeliveryStatus = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    LastDeliveryDate = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    PurchasingOfficer = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    PurchasingStatus = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Notes = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    UpdatedBy = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    UpdatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseRegularPurchaseSchedules", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseRegularPurchaseSchedules_WarehouseCode_ScheduleCode",
                table: "WarehouseRegularPurchaseSchedules",
                columns: new[] { "WarehouseCode", "ScheduleCode" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "WarehouseRegularPurchaseSchedules");
        }
    }
}
