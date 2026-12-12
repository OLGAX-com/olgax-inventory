using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Aurevix.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddWarehouseProfilePreferences : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "NotificationsEnabled",
                table: "WarehouseUserProfiles",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "ThemePreference",
                table: "WarehouseUserProfiles",
                type: "character varying(16)",
                maxLength: 16,
                nullable: false,
                defaultValue: "");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "NotificationsEnabled",
                table: "WarehouseUserProfiles");

            migrationBuilder.DropColumn(
                name: "ThemePreference",
                table: "WarehouseUserProfiles");
        }
    }
}
