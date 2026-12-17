using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Aurevix.Api.Data.Migrations
{
    public partial class AddSharedChatClearCursor : Migration
    {
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<long>(
                name: "ClearedThroughSequence",
                table: "ChatParticipants",
                type: "bigint",
                nullable: false,
                defaultValue: 0L);
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(name: "ClearedThroughSequence", table: "ChatParticipants");
        }
    }
}
