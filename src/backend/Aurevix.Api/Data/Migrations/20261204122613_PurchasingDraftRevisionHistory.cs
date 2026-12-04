using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Aurevix.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class PurchasingDraftRevisionHistory : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "PurchaseOrderRevisions",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    PurchaseOrderId = table.Column<Guid>(type: "uuid", nullable: false),
                    Reference = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Revision = table.Column<int>(type: "integer", nullable: false),
                    Status = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    SupplierId = table.Column<string>(type: "character varying(128)", maxLength: 128, nullable: false),
                    SupplierNameSnapshot = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    WarehouseId = table.Column<string>(type: "character varying(128)", maxLength: 128, nullable: false),
                    WarehouseNameSnapshot = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    OrderCreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    CreatedByUserId = table.Column<string>(type: "character varying(450)", maxLength: 450, nullable: false),
                    ExpectedDeliveryDate = table.Column<DateOnly>(type: "date", nullable: true),
                    Notes = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: true),
                    ChangedByUserId = table.Column<string>(type: "character varying(450)", maxLength: 450, nullable: false),
                    ChangedByUsernameSnapshot = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: false),
                    ChangedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PurchaseOrderRevisions", x => x.Id);
                    table.CheckConstraint("CK_PurchaseOrderRevisions_DraftOnly", "\"Status\" = 'Draft'");
                    table.ForeignKey(
                        name: "FK_PurchaseOrderRevisions_AspNetUsers_ChangedByUserId",
                        column: x => x.ChangedByUserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_PurchaseOrderRevisions_AspNetUsers_CreatedByUserId",
                        column: x => x.CreatedByUserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_PurchaseOrderRevisions_PurchaseOrders_PurchaseOrderId",
                        column: x => x.PurchaseOrderId,
                        principalTable: "PurchaseOrders",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "PurchaseOrderRevisionLines",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    PurchaseOrderRevisionId = table.Column<Guid>(type: "uuid", nullable: false),
                    LineNumber = table.Column<int>(type: "integer", nullable: false),
                    ProductId = table.Column<string>(type: "character varying(128)", maxLength: 128, nullable: false),
                    ProductCodeSnapshot = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    ProductNameSnapshot = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    UnitSnapshot = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    Quantity = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PurchaseOrderRevisionLines", x => x.Id);
                    table.CheckConstraint("CK_PurchaseOrderRevisionLines_LineNumber_Positive", "\"LineNumber\" > 0");
                    table.CheckConstraint("CK_PurchaseOrderRevisionLines_Quantity_Positive", "\"Quantity\" > 0");
                    table.ForeignKey(
                        name: "FK_PurchaseOrderRevisionLines_PurchaseOrderRevisions_PurchaseO~",
                        column: x => x.PurchaseOrderRevisionId,
                        principalTable: "PurchaseOrderRevisions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_PurchaseOrderRevisionLines_PurchaseOrderRevisionId_LineNumb~",
                table: "PurchaseOrderRevisionLines",
                columns: new[] { "PurchaseOrderRevisionId", "LineNumber" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_PurchaseOrderRevisions_ChangedByUserId",
                table: "PurchaseOrderRevisions",
                column: "ChangedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_PurchaseOrderRevisions_CreatedByUserId",
                table: "PurchaseOrderRevisions",
                column: "CreatedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_PurchaseOrderRevisions_PurchaseOrderId_ChangedAtUtc",
                table: "PurchaseOrderRevisions",
                columns: new[] { "PurchaseOrderId", "ChangedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_PurchaseOrderRevisions_PurchaseOrderId_Revision",
                table: "PurchaseOrderRevisions",
                columns: new[] { "PurchaseOrderId", "Revision" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "PurchaseOrderRevisionLines");

            migrationBuilder.DropTable(
                name: "PurchaseOrderRevisions");
        }
    }
}
