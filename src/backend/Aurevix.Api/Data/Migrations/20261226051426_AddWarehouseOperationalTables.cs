using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Aurevix.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddWarehouseOperationalTables : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "WarehouseAdjustmentHistories",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    WarehouseCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    AdjustmentCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Sku = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    ProductName = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Location = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    RecordedQty = table.Column<int>(type: "integer", nullable: false),
                    CountedQty = table.Column<int>(type: "integer", nullable: false),
                    Variance = table.Column<int>(type: "integer", nullable: false),
                    Reason = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: false),
                    DateLabel = table.Column<string>(type: "character varying(48)", maxLength: 48, nullable: false),
                    ReportedBy = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    ActionBy = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    ActionType = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Status = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    RecordedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseAdjustmentHistories", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "WarehouseAuditCodes",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    WarehouseCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    EventCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseAuditCodes", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "WarehouseExceptionDecisionHistories",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    WarehouseCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    ExceptionCode = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    IssueCategory = table.Column<string>(type: "character varying(24)", maxLength: 24, nullable: false),
                    CategoryLabel = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    Sku = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    ProductName = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    AffectedQty = table.Column<int>(type: "integer", nullable: false),
                    Unit = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Supplier = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    Location = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    Reason = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: false),
                    ExpiryDate = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    ReportedBy = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    DecidedBy = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    DecisionStatus = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Notes = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    DateLabel = table.Column<string>(type: "character varying(48)", maxLength: 48, nullable: false),
                    RecordedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseExceptionDecisionHistories", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "WarehouseExceptionDisposals",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    WarehouseCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    DisposalCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    ExceptionId = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    Sku = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    ProductName = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Quantity = table.Column<int>(type: "integer", nullable: false),
                    DisposalMethod = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    Reason = table.Column<string>(type: "character varying(240)", maxLength: 240, nullable: false),
                    Notes = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    ExpiryDate = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    DateLabel = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Status = table.Column<string>(type: "character varying(48)", maxLength: 48, nullable: false),
                    MeasureLabel = table.Column<string>(type: "text", nullable: false),
                    CreatedBy = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseExceptionDisposals", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "WarehouseExceptionDispositions",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    WarehouseCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    DispositionCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    DispositionType = table.Column<string>(type: "character varying(24)", maxLength: 24, nullable: false),
                    ExceptionId = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    Sku = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    ProductName = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Quantity = table.Column<int>(type: "integer", nullable: false),
                    OriginalUnitPriceLkr = table.Column<decimal>(type: "numeric(18,2)", precision: 18, scale: 2, nullable: false),
                    DiscountPercent = table.Column<int>(type: "integer", nullable: false),
                    DiscountedUnitPriceLkr = table.Column<decimal>(type: "numeric(18,2)", precision: 18, scale: 2, nullable: false),
                    TargetOrOrganization = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    Reason = table.Column<string>(type: "character varying(240)", maxLength: 240, nullable: false),
                    Notes = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    ExpiryDate = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    DateLabel = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Status = table.Column<string>(type: "character varying(48)", maxLength: 48, nullable: false),
                    MeasureLabel = table.Column<string>(type: "text", nullable: false),
                    CreatedBy = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseExceptionDispositions", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "WarehouseProductExpiryRules",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    WarehouseCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Sku = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    ThresholdDays = table.Column<int>(type: "integer", nullable: false),
                    UpdatedBy = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    UpdatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseProductExpiryRules", x => x.Id);
                });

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

            migrationBuilder.CreateTable(
                name: "WarehouseStockEntries",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    WarehouseCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Sku = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    Barcode = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    ProductName = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    EntryType = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    AddedQty = table.Column<int>(type: "integer", nullable: false),
                    StockBefore = table.Column<int>(type: "integer", nullable: false),
                    StockAfter = table.Column<int>(type: "integer", nullable: false),
                    UnitPriceLkr = table.Column<decimal>(type: "numeric(18,2)", precision: 18, scale: 2, nullable: false),
                    TotalPriceLkr = table.Column<decimal>(type: "numeric(18,2)", precision: 18, scale: 2, nullable: false),
                    ExpiryDate = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    ZoneCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    LocationSummary = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    Actor = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    Notes = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    BrandName = table.Column<string>(type: "text", nullable: false),
                    Manufacturer = table.Column<string>(type: "text", nullable: false),
                    NetWeight = table.Column<string>(type: "text", nullable: false),
                    Variant = table.Column<string>(type: "text", nullable: false),
                    CountryOfRegistration = table.Column<string>(type: "text", nullable: false),
                    Department = table.Column<string>(type: "text", nullable: false),
                    BatchNumber = table.Column<string>(type: "text", nullable: false),
                    RecordedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseStockEntries", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseAdjustmentHistories_WarehouseCode_RecordedAtUtc",
                table: "WarehouseAdjustmentHistories",
                columns: new[] { "WarehouseCode", "RecordedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseAuditCodes_WarehouseCode",
                table: "WarehouseAuditCodes",
                column: "WarehouseCode");

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseExceptionDecisionHistories_WarehouseCode_RecordedA~",
                table: "WarehouseExceptionDecisionHistories",
                columns: new[] { "WarehouseCode", "RecordedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseExceptionDisposals_WarehouseCode_DisposalCode",
                table: "WarehouseExceptionDisposals",
                columns: new[] { "WarehouseCode", "DisposalCode" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseExceptionDispositions_WarehouseCode_DispositionCode",
                table: "WarehouseExceptionDispositions",
                columns: new[] { "WarehouseCode", "DispositionCode" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseProductExpiryRules_WarehouseCode_Sku",
                table: "WarehouseProductExpiryRules",
                columns: new[] { "WarehouseCode", "Sku" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseRegularPurchaseSchedules_WarehouseCode_ScheduleCode",
                table: "WarehouseRegularPurchaseSchedules",
                columns: new[] { "WarehouseCode", "ScheduleCode" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseStockEntries_WarehouseCode_Sku",
                table: "WarehouseStockEntries",
                columns: new[] { "WarehouseCode", "Sku" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "WarehouseAdjustmentHistories");

            migrationBuilder.DropTable(
                name: "WarehouseAuditCodes");

            migrationBuilder.DropTable(
                name: "WarehouseExceptionDecisionHistories");

            migrationBuilder.DropTable(
                name: "WarehouseExceptionDisposals");

            migrationBuilder.DropTable(
                name: "WarehouseExceptionDispositions");

            migrationBuilder.DropTable(
                name: "WarehouseProductExpiryRules");

            migrationBuilder.DropTable(
                name: "WarehouseRegularPurchaseSchedules");

            migrationBuilder.DropTable(
                name: "WarehouseStockEntries");
        }
    }
}
