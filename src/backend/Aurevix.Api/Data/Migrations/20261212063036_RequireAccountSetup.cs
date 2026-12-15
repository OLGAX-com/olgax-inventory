using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Aurevix.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class RequireAccountSetup : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "AccountSetup",
                table: "AspNetUsers",
                type: "integer",
                nullable: false,
                defaultValue: 0);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "AccountSetup",
                table: "AspNetUsers");
        }
    }
}
