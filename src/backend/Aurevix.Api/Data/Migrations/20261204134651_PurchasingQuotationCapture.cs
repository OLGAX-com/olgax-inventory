using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Aurevix.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class PurchasingQuotationCapture : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "PurchasingQuotations",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Reference = table.Column<string>(type: "character varying(24)", maxLength: 24, nullable: false),
                    SupplierExternalId = table.Column<string>(type: "character varying(128)", maxLength: 128, nullable: false),
                    SupplierNameSnapshot = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    ExternalQuotationReference = table.Column<string>(type: "character varying(128)", maxLength: 128, nullable: true),
                    QuotationDate = table.Column<DateOnly>(type: "date", nullable: false),
                    ValidFrom = table.Column<DateOnly>(type: "date", nullable: true),
                    ValidUntil = table.Column<DateOnly>(type: "date", nullable: true),
                    CurrencyCode = table.Column<string>(type: "character varying(3)", maxLength: 3, nullable: false),
                    Notes = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: true),
                    CreatedByUserId = table.Column<string>(type: "character varying(450)", maxLength: 450, nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    UpdatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    Revision = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PurchasingQuotations", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PurchasingQuotations_AspNetUsers_CreatedByUserId",
                        column: x => x.CreatedByUserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "PurchasingQuotationHistory",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    PurchasingQuotationId = table.Column<Guid>(type: "uuid", nullable: false),
                    Revision = table.Column<int>(type: "integer", nullable: false),
                    SupplierExternalId = table.Column<string>(type: "character varying(128)", maxLength: 128, nullable: false),
                    SupplierNameSnapshot = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    ExternalQuotationReference = table.Column<string>(type: "character varying(128)", maxLength: 128, nullable: true),
                    QuotationDate = table.Column<DateOnly>(type: "date", nullable: false),
                    ValidFrom = table.Column<DateOnly>(type: "date", nullable: true),
                    ValidUntil = table.Column<DateOnly>(type: "date", nullable: true),
                    CurrencyCode = table.Column<string>(type: "character varying(3)", maxLength: 3, nullable: false),
                    Notes = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: true),
                    ChangedByUserId = table.Column<string>(type: "character varying(450)", maxLength: 450, nullable: false),
                    ChangedByUsernameSnapshot = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: false),
                    ChangedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PurchasingQuotationHistory", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PurchasingQuotationHistory_AspNetUsers_ChangedByUserId",
                        column: x => x.ChangedByUserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_PurchasingQuotationHistory_PurchasingQuotations_PurchasingQ~",
                        column: x => x.PurchasingQuotationId,
                        principalTable: "PurchasingQuotations",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "PurchasingQuotationLines",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    PurchasingQuotationId = table.Column<Guid>(type: "uuid", nullable: false),
                    LineNumber = table.Column<int>(type: "integer", nullable: false),
                    ProductExternalId = table.Column<string>(type: "character varying(128)", maxLength: 128, nullable: false),
                    ProductCodeSnapshot = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    ProductNameSnapshot = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    UnitSnapshot = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    QuotedQuantity = table.Column<decimal>(type: "numeric(18,3)", precision: 18, scale: 3, nullable: false),
                    UnitPrice = table.Column<decimal>(type: "numeric(18,4)", precision: 18, scale: 4, nullable: false),
                    AvailableQuantity = table.Column<decimal>(type: "numeric(18,3)", precision: 18, scale: 3, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PurchasingQuotationLines", x => x.Id);
                    table.CheckConstraint("CK_PurchasingQuotationLines_AvailableQuantity_NonNegative", "\"AvailableQuantity\" IS NULL OR \"AvailableQuantity\" >= 0");
                    table.CheckConstraint("CK_PurchasingQuotationLines_QuotedQuantity_Positive", "\"QuotedQuantity\" > 0");
                    table.CheckConstraint("CK_PurchasingQuotationLines_UnitPrice_NonNegative", "\"UnitPrice\" >= 0");
                    table.ForeignKey(
                        name: "FK_PurchasingQuotationLines_PurchasingQuotations_PurchasingQuo~",
                        column: x => x.PurchasingQuotationId,
                        principalTable: "PurchasingQuotations",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "PurchasingQuotationHistoryLines",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    PurchasingQuotationHistoryId = table.Column<Guid>(type: "uuid", nullable: false),
                    LineNumber = table.Column<int>(type: "integer", nullable: false),
                    ProductExternalId = table.Column<string>(type: "character varying(128)", maxLength: 128, nullable: false),
                    ProductCodeSnapshot = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    ProductNameSnapshot = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    UnitSnapshot = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    QuotedQuantity = table.Column<decimal>(type: "numeric(18,3)", precision: 18, scale: 3, nullable: false),
                    UnitPrice = table.Column<decimal>(type: "numeric(18,4)", precision: 18, scale: 4, nullable: false),
                    AvailableQuantity = table.Column<decimal>(type: "numeric(18,3)", precision: 18, scale: 3, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PurchasingQuotationHistoryLines", x => x.Id);
                    table.CheckConstraint("CK_PurchasingQuotationHistoryLines_AvailableQuantity_NonNegati~", "\"AvailableQuantity\" IS NULL OR \"AvailableQuantity\" >= 0");
                    table.CheckConstraint("CK_PurchasingQuotationHistoryLines_QuotedQuantity_Positive", "\"QuotedQuantity\" > 0");
                    table.CheckConstraint("CK_PurchasingQuotationHistoryLines_UnitPrice_NonNegative", "\"UnitPrice\" >= 0");
                    table.ForeignKey(
                        name: "FK_PurchasingQuotationHistoryLines_PurchasingQuotationHistory_~",
                        column: x => x.PurchasingQuotationHistoryId,
                        principalTable: "PurchasingQuotationHistory",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_PurchasingQuotationHistory_ChangedByUserId",
                table: "PurchasingQuotationHistory",
                column: "ChangedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_PurchasingQuotationHistory_PurchasingQuotationId_Revision",
                table: "PurchasingQuotationHistory",
                columns: new[] { "PurchasingQuotationId", "Revision" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_PurchasingQuotationHistoryLines_PurchasingQuotationHistoryI~",
                table: "PurchasingQuotationHistoryLines",
                columns: new[] { "PurchasingQuotationHistoryId", "LineNumber" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_PurchasingQuotationLines_ProductExternalId_UnitSnapshot",
                table: "PurchasingQuotationLines",
                columns: new[] { "ProductExternalId", "UnitSnapshot" });

            migrationBuilder.CreateIndex(
                name: "IX_PurchasingQuotationLines_PurchasingQuotationId_LineNumber",
                table: "PurchasingQuotationLines",
                columns: new[] { "PurchasingQuotationId", "LineNumber" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_PurchasingQuotations_CreatedByUserId_UpdatedAtUtc",
                table: "PurchasingQuotations",
                columns: new[] { "CreatedByUserId", "UpdatedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_PurchasingQuotations_Reference",
                table: "PurchasingQuotations",
                column: "Reference",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_PurchasingQuotations_SupplierExternalId",
                table: "PurchasingQuotations",
                column: "SupplierExternalId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "PurchasingQuotationHistoryLines");

            migrationBuilder.DropTable(
                name: "PurchasingQuotationLines");

            migrationBuilder.DropTable(
                name: "PurchasingQuotationHistory");

            migrationBuilder.DropTable(
                name: "PurchasingQuotations");
        }
    }
}
