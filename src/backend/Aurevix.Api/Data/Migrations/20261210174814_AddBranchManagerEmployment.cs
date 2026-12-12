using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Aurevix.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddBranchManagerEmployment : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "BranchManagerEmployment",
                columns: table => new
                {
                    UserId = table.Column<string>(type: "text", nullable: false),
                    WarehouseId = table.Column<Guid>(type: "uuid", nullable: true),
                    JoinedDate = table.Column<DateOnly>(type: "date", nullable: true),
                    ExperienceMonths = table.Column<int>(type: "integer", nullable: true),
                    EmploymentType = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: true),
                    EmployeeId = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: true),
                    MonthlySalary = table.Column<decimal>(type: "numeric(16,2)", precision: 16, scale: 2, nullable: true),
                    SalaryCurrency = table.Column<string>(type: "character varying(3)", maxLength: 3, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_BranchManagerEmployment", x => x.UserId);
                    table.CheckConstraint("CK_BranchManagerEmployment_Experience", "\"ExperienceMonths\" >= 0");
                    table.CheckConstraint("CK_BranchManagerEmployment_Salary", "(\"MonthlySalary\" IS NULL AND \"SalaryCurrency\" IS NULL) OR (\"MonthlySalary\" IS NOT NULL AND \"MonthlySalary\" >= 0 AND \"SalaryCurrency\" IS NOT NULL AND length(\"SalaryCurrency\") = 3)");
                    table.ForeignKey(
                        name: "FK_BranchManagerEmployment_BranchMembers_UserId",
                        column: x => x.UserId,
                        principalTable: "BranchMembers",
                        principalColumn: "UserId",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_BranchManagerEmployment_Locations_WarehouseId",
                        column: x => x.WarehouseId,
                        principalTable: "Locations",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_BranchManagerEmployment_WarehouseId",
                table: "BranchManagerEmployment",
                column: "WarehouseId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "BranchManagerEmployment");
        }
    }
}
