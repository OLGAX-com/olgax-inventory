using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Aurevix.Api.Data.Migrations;

/// <inheritdoc />
public partial class SupplierDeliveryNotes : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "SupplierDeliveryNotes",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uuid", nullable: false),
                PurchaseOrderId = table.Column<Guid>(type: "uuid", nullable: false),
                Reference = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                IssuedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                SupplierName = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                WarehouseName = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_SupplierDeliveryNotes", x => x.Id);
                table.CheckConstraint("CK_SupplierDeliveryNotes_Reference", "length(\"Reference\") > 0");
                table.ForeignKey("FK_SupplierDeliveryNotes_SupplierOrders_PurchaseOrderId", x => x.PurchaseOrderId,
                    "SupplierOrders", "PurchaseOrderId", onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "SupplierDeliveryNoteLines",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uuid", nullable: false),
                DeliveryNoteId = table.Column<Guid>(type: "uuid", nullable: false),
                RevisionLineId = table.Column<Guid>(type: "uuid", nullable: false),
                Sku = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                ProductName = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                Unit = table.Column<string>(type: "character varying(60)", maxLength: 60, nullable: false),
                Quantity = table.Column<int>(type: "integer", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_SupplierDeliveryNoteLines", x => x.Id);
                table.CheckConstraint("CK_SupplierDeliveryNoteLines_Quantity", "\"Quantity\" > 0");
                table.ForeignKey("FK_SupplierDeliveryNoteLines_PurchaseOrderRevisionLines_RevisionLineId", x => x.RevisionLineId,
                    "PurchaseOrderRevisionLines", "Id", onDelete: ReferentialAction.Restrict);
                table.ForeignKey("FK_SupplierDeliveryNoteLines_SupplierDeliveryNotes_DeliveryNoteId", x => x.DeliveryNoteId,
                    "SupplierDeliveryNotes", "Id", onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateIndex("IX_SupplierDeliveryNotes_PurchaseOrderId", "SupplierDeliveryNotes", "PurchaseOrderId");
        migrationBuilder.CreateIndex("IX_SupplierDeliveryNotes_Reference", "SupplierDeliveryNotes", "Reference", unique: true);
        migrationBuilder.CreateIndex("IX_SupplierDeliveryNoteLines_DeliveryNoteId_RevisionLineId", "SupplierDeliveryNoteLines",
            new[] { "DeliveryNoteId", "RevisionLineId" }, unique: true);
        migrationBuilder.CreateIndex("IX_SupplierDeliveryNoteLines_RevisionLineId", "SupplierDeliveryNoteLines", "RevisionLineId");
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(name: "SupplierDeliveryNoteLines");
        migrationBuilder.DropTable(name: "SupplierDeliveryNotes");
    }
}
