using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Aurevix.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class AdminProvisioningAndRecovery : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "PasswordResetTickets", columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<string>(type: "text", nullable: false),
                    TicketDigest = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    NormalizedEmail = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    ExpiresAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    ConsumedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                }, constraints: table =>
                {
                    table.PrimaryKey("PK_PasswordResetTickets", x => x.Id);
                    table.ForeignKey("FK_PasswordResetTickets_AspNetUsers_UserId", x => x.UserId, "AspNetUsers", "Id", onDelete: ReferentialAction.Cascade);
                });
            migrationBuilder.CreateTable(
                name: "VerificationChallenges", columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<string>(type: "text", nullable: false),
                    Purpose = table.Column<int>(type: "integer", nullable: false),
                    NormalizedEmail = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: false),
                    CodeDigest = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    ExpiresAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    AttemptCount = table.Column<int>(type: "integer", nullable: false),
                    ConsumedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    InvalidatedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    DeliveryStatus = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false)
                }, constraints: table =>
                {
                    table.PrimaryKey("PK_VerificationChallenges", x => x.Id);
                    table.ForeignKey("FK_VerificationChallenges_AspNetUsers_UserId", x => x.UserId, "AspNetUsers", "Id", onDelete: ReferentialAction.Cascade);
                });
            migrationBuilder.CreateIndex(name: "IX_PasswordResetTickets_ExpiresAtUtc", table: "PasswordResetTickets", column: "ExpiresAtUtc");
            migrationBuilder.CreateIndex(name: "IX_PasswordResetTickets_TicketDigest", table: "PasswordResetTickets", column: "TicketDigest", unique: true);
            migrationBuilder.CreateIndex(name: "IX_PasswordResetTickets_UserId", table: "PasswordResetTickets", column: "UserId");
            migrationBuilder.CreateIndex(name: "IX_VerificationChallenges_ExpiresAtUtc", table: "VerificationChallenges", column: "ExpiresAtUtc");
            migrationBuilder.CreateIndex(name: "IX_VerificationChallenges_UserId_Purpose_CreatedAtUtc", table: "VerificationChallenges", columns: new[] { "UserId", "Purpose", "CreatedAtUtc" });

            migrationBuilder.Sql(@"
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM ""AspNetUsers""
        WHERE ""NormalizedEmail"" IS NOT NULL AND ""NormalizedEmail"" <> ''
        GROUP BY ""NormalizedEmail"" HAVING COUNT(*) > 1
    ) THEN
        RAISE EXCEPTION 'AUREVIX migration blocked: duplicate normalized emails exist. Resolve without deleting accounts and rerun.';
    END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS ""IX_AspNetUsers_NormalizedEmail_Unique""
ON ""AspNetUsers"" (""NormalizedEmail"")
WHERE ""NormalizedEmail"" IS NOT NULL AND ""NormalizedEmail"" <> '';");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("DROP INDEX IF EXISTS \"IX_AspNetUsers_NormalizedEmail_Unique\";");
            migrationBuilder.DropTable(name: "PasswordResetTickets");
            migrationBuilder.DropTable(name: "VerificationChallenges");
        }
    }
}
