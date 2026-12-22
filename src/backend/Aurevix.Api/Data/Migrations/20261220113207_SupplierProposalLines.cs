using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Aurevix.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class SupplierProposalLines : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "SupplierProposalLines",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    SupplierProposalId = table.Column<Guid>(type: "uuid", nullable: false),
                    ProductSkuId = table.Column<Guid>(type: "uuid", nullable: false),
                    SkuSnapshot = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    ProductNameSnapshot = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    UnitNameSnapshot = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                    ProposedOrderQuantity = table.Column<int>(type: "integer", nullable: false),
                    UnitPrice = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
                    MinimumOrderQuantity = table.Column<int>(type: "integer", nullable: false),
                    AvailableQuantity = table.Column<decimal>(type: "numeric(16,3)", precision: 16, scale: 3, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SupplierProposalLines", x => x.Id);
                    table.CheckConstraint("CK_SupplierProposalLines_AvailableQuantity", "\"AvailableQuantity\" IS NULL OR \"AvailableQuantity\" >= 0");
                    table.CheckConstraint("CK_SupplierProposalLines_MinimumQuantity", "\"MinimumOrderQuantity\" > 0");
                    table.CheckConstraint("CK_SupplierProposalLines_ProposedQuantity", "\"ProposedOrderQuantity\" > 0");
                    table.CheckConstraint("CK_SupplierProposalLines_UnitPrice", "\"UnitPrice\" > 0");
                    table.ForeignKey(
                        name: "FK_SupplierProposalLines_ProductSku",
                        column: x => x.ProductSkuId,
                        principalTable: "ProductSkus",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_SupplierProposalLines_Proposal",
                        column: x => x.SupplierProposalId,
                        principalTable: "SupplierProposals",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_SupplierProposalLines_ProductSkuId",
                table: "SupplierProposalLines",
                column: "ProductSkuId");

            migrationBuilder.CreateIndex(
                name: "IX_SupplierProposalLines_SupplierProposalId_ProductSkuId",
                table: "SupplierProposalLines",
                columns: new[] { "SupplierProposalId", "ProductSkuId" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "SupplierProposalLines");
        }
    }
}
