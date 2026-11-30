using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Aurevix.Api.Data.Migrations;

public partial class AddAdminAccountFullName : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder) => migrationBuilder.AddColumn<string>(
        name: "FullName", table: "AspNetUsers", type: "character varying(120)", maxLength: 120, nullable: true);

    protected override void Down(MigrationBuilder migrationBuilder) => migrationBuilder.DropColumn(
        name: "FullName", table: "AspNetUsers");
}
