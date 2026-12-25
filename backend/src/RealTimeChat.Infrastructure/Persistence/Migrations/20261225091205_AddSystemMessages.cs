using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace RealTimeChat.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddSystemMessages : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid[]>(
                name: "affected_user_ids",
                table: "messages",
                type: "uuid[]",
                nullable: false,
                defaultValue: new Guid[0]);

            migrationBuilder.AddColumn<string>(
                name: "kind",
                table: "messages",
                type: "character varying(20)",
                maxLength: 20,
                nullable: false,
                // People wrote all the existing messages.
                defaultValue: "Text");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "affected_user_ids",
                table: "messages");

            migrationBuilder.DropColumn(
                name: "kind",
                table: "messages");
        }
    }
}
