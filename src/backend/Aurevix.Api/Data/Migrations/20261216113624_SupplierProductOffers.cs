using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Aurevix.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class SupplierProductOffers : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "SupplierOffers",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    SupplierId = table.Column<string>(type: "character varying(128)", maxLength: 128, nullable: false),
                    ProductSkuId = table.Column<Guid>(type: "uuid", nullable: false),
                    CurrencyCode = table.Column<string>(type: "character varying(3)", maxLength: 3, nullable: false),
                    UnitPrice = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
                    AvailableQuantity = table.Column<decimal>(type: "numeric(16,3)", precision: 16, scale: 3, nullable: true),
                    ValidUntilUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    Status = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    Version = table.Column<int>(type: "integer", nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    UpdatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SupplierOffers", x => x.Id);
                    table.CheckConstraint("CK_SupplierOffers_AvailableQuantity_NonNegative", "\"AvailableQuantity\" IS NULL OR \"AvailableQuantity\" >= 0");
                    table.CheckConstraint("CK_SupplierOffers_Currency_LKR", "\"CurrencyCode\" = 'LKR'");
                    table.CheckConstraint("CK_SupplierOffers_Status", "\"Status\" IN ('Active', 'Withdrawn')");
                    table.CheckConstraint("CK_SupplierOffers_UnitPrice_Positive", "\"UnitPrice\" > 0");
                    table.CheckConstraint("CK_SupplierOffers_Version_Positive", "\"Version\" > 0");
                    table.ForeignKey(
                        name: "FK_SupplierOffers_AspNetUsers_SupplierId",
                        column: x => x.SupplierId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_SupplierOffers_ProductSkus_ProductSkuId",
                        column: x => x.ProductSkuId,
                        principalTable: "ProductSkus",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "SupplierOfferRevisions",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    SupplierOfferId = table.Column<Guid>(type: "uuid", nullable: false),
                    Revision = table.Column<int>(type: "integer", nullable: false),
                    ProductSkuId = table.Column<Guid>(type: "uuid", nullable: false),
                    SkuSnapshot = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    ProductNameSnapshot = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    UnitNameSnapshot = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                    CurrencyCode = table.Column<string>(type: "character varying(3)", maxLength: 3, nullable: false),
                    UnitPrice = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
                    AvailableQuantity = table.Column<decimal>(type: "numeric(16,3)", precision: 16, scale: 3, nullable: true),
                    ValidUntilUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    Status = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    ActorId = table.Column<string>(type: "character varying(128)", maxLength: 128, nullable: false),
                    ChangedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SupplierOfferRevisions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_SupplierOfferRevisions_AspNetUsers_ActorId",
                        column: x => x.ActorId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_SupplierOfferRevisions_SupplierOffers_SupplierOfferId",
                        column: x => x.SupplierOfferId,
                        principalTable: "SupplierOffers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_SupplierOfferRevisions_ActorId",
                table: "SupplierOfferRevisions",
                column: "ActorId");

            migrationBuilder.CreateIndex(
                name: "IX_SupplierOfferRevisions_SupplierOfferId_Revision",
                table: "SupplierOfferRevisions",
                columns: new[] { "SupplierOfferId", "Revision" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_SupplierOffers_ProductSkuId_Status_ValidUntilUtc",
                table: "SupplierOffers",
                columns: new[] { "ProductSkuId", "Status", "ValidUntilUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_SupplierOffers_SupplierId_ProductSkuId",
                table: "SupplierOffers",
                columns: new[] { "SupplierId", "ProductSkuId" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "SupplierOfferRevisions");

            migrationBuilder.DropTable(
                name: "SupplierOffers");
        }
    }
}
