using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Aurevix.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class SupplierLowStockOpportunities : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "LowStockOpportunities",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Reference = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    ProductSkuId = table.Column<Guid>(type: "uuid", nullable: false),
                    PurchasingManagerId = table.Column<string>(type: "character varying(128)", maxLength: 128, nullable: false),
                    SupplierId = table.Column<string>(type: "character varying(128)", maxLength: 128, nullable: false),
                    RequiredQuantity = table.Column<int>(type: "integer", nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    Status = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    Version = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LowStockOpportunities", x => x.Id);
                    table.CheckConstraint("CK_LowStockOpportunities_RequiredQuantity", "\"RequiredQuantity\" > 0");
                    table.CheckConstraint("CK_LowStockOpportunities_Status", "\"Status\" IN ('Active', 'Withdrawn')");
                    table.CheckConstraint("CK_LowStockOpportunities_Version", "\"Version\" > 0");
                    table.ForeignKey(
                        name: "FK_LowStockOpportunities_AspNetUsers_PurchasingManagerId",
                        column: x => x.PurchasingManagerId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_LowStockOpportunities_AspNetUsers_SupplierId",
                        column: x => x.SupplierId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_LowStockOpportunities_ProductSkus_ProductSkuId",
                        column: x => x.ProductSkuId,
                        principalTable: "ProductSkus",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_LowStockOpportunities_ProductSkuId_SupplierId",
                table: "LowStockOpportunities",
                columns: new[] { "ProductSkuId", "SupplierId" },
                unique: true,
                filter: "\"Status\" = 'Active'");

            migrationBuilder.CreateIndex(
                name: "IX_LowStockOpportunities_PurchasingManagerId_Status_CreatedAtU~",
                table: "LowStockOpportunities",
                columns: new[] { "PurchasingManagerId", "Status", "CreatedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_LowStockOpportunities_Reference",
                table: "LowStockOpportunities",
                column: "Reference",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_LowStockOpportunities_SupplierId_Status_CreatedAtUtc",
                table: "LowStockOpportunities",
                columns: new[] { "SupplierId", "Status", "CreatedAtUtc" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "LowStockOpportunities");
        }
    }
}
