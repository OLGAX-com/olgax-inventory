using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Aurevix.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class PurchasingUserPreferences : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "PurchasingUserPreferences",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<string>(type: "character varying(450)", maxLength: 450, nullable: false),
                    DefaultScreen = table.Column<string>(type: "character varying(3)", maxLength: 3, nullable: false),
                    DisplayDensity = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    DefaultSearchText = table.Column<string>(type: "character varying(128)", maxLength: 128, nullable: false),
                    DefaultReportPeriodDays = table.Column<int>(type: "integer", nullable: false),
                    NotifyOnSupplierResponses = table.Column<bool>(type: "boolean", nullable: false),
                    NotifyOnDeliveryUpdates = table.Column<bool>(type: "boolean", nullable: false),
                    NotifyOnInvoiceUpdates = table.Column<bool>(type: "boolean", nullable: false),
                    UpdatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    Revision = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PurchasingUserPreferences", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PurchasingUserPreferences_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_PurchasingUserPreferences_UserId",
                table: "PurchasingUserPreferences",
                column: "UserId",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "PurchasingUserPreferences");
        }
    }
}
