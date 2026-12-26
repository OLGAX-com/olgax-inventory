using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Aurevix.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddWarehouseStaffDutySchedules : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "WarehouseStaffDutySchedules",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    WarehouseCode = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    StaffUsername = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    StaffId = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    StaffName = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    WorkingHours = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                    WorkDaysPerWeek = table.Column<int>(type: "integer", nullable: false),
                    WorkingDays = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    AssignedDutiesJson = table.Column<string>(type: "character varying(4000)", maxLength: 4000, nullable: false),
                    UpdatedBy = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    UpdatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    Version = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WarehouseStaffDutySchedules", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_WarehouseStaffDutySchedules_WarehouseCode_StaffUsername",
                table: "WarehouseStaffDutySchedules",
                columns: new[] { "WarehouseCode", "StaffUsername" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "WarehouseStaffDutySchedules");
        }
    }
}
