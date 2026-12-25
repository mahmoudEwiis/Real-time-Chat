using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace RealTimeChat.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddGroups : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterColumn<string>(
                name: "direct_key",
                table: "conversations",
                type: "character varying(65)",
                maxLength: 65,
                nullable: true,
                oldClrType: typeof(string),
                oldType: "character varying(65)",
                oldMaxLength: 65);

            migrationBuilder.AddColumn<string>(
                name: "name",
                table: "conversations",
                type: "character varying(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "role",
                table: "conversation_members",
                type: "character varying(20)",
                maxLength: 20,
                nullable: false,
                // Everybody in the existing conversations, which are all direct.
                defaultValue: "Member");

            migrationBuilder.AddCheckConstraint(
                name: "ck_conversations_direct_or_group",
                table: "conversations",
                sql: "(direct_key IS NULL) <> (name IS NULL)");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "ck_conversations_direct_or_group",
                table: "conversations");

            migrationBuilder.DropColumn(
                name: "name",
                table: "conversations");

            migrationBuilder.DropColumn(
                name: "role",
                table: "conversation_members");

            migrationBuilder.AlterColumn<string>(
                name: "direct_key",
                table: "conversations",
                type: "character varying(65)",
                maxLength: 65,
                nullable: false,
                defaultValue: "",
                oldClrType: typeof(string),
                oldType: "character varying(65)",
                oldMaxLength: 65,
                oldNullable: true);
        }
    }
}
