using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace RealTimeChat.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddAdministration : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "suspended_at",
                table: "users",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "resolved_at",
                table: "reports",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "resolved_by_id",
                table: "reports",
                type: "uuid",
                nullable: true);

            migrationBuilder.InsertData(
                table: "roles",
                columns: new[] { "id", "concurrency_stamp", "name", "normalized_name" },
                values: new object[] { new Guid("0199f000-0000-7000-8000-000000000001"), "0199f000-0000-7000-8000-000000000001", "administrator", "ADMINISTRATOR" });

            migrationBuilder.CreateIndex(
                name: "ix_reports_open",
                table: "reports",
                columns: new[] { "reported_at", "id" },
                filter: "resolved_at IS NULL");

            migrationBuilder.CreateIndex(
                name: "ix_reports_resolved",
                table: "reports",
                columns: new[] { "reported_at", "id" },
                filter: "resolved_at IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "ix_reports_resolved_by_id",
                table: "reports",
                column: "resolved_by_id");

            migrationBuilder.AddForeignKey(
                name: "fk_reports_users_resolved_by_id",
                table: "reports",
                column: "resolved_by_id",
                principalTable: "users",
                principalColumn: "id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "fk_reports_users_resolved_by_id",
                table: "reports");

            migrationBuilder.DropIndex(
                name: "ix_reports_open",
                table: "reports");

            migrationBuilder.DropIndex(
                name: "ix_reports_resolved",
                table: "reports");

            migrationBuilder.DropIndex(
                name: "ix_reports_resolved_by_id",
                table: "reports");

            migrationBuilder.DeleteData(
                table: "roles",
                keyColumn: "id",
                keyValue: new Guid("0199f000-0000-7000-8000-000000000001"));

            migrationBuilder.DropColumn(
                name: "suspended_at",
                table: "users");

            migrationBuilder.DropColumn(
                name: "resolved_at",
                table: "reports");

            migrationBuilder.DropColumn(
                name: "resolved_by_id",
                table: "reports");
        }
    }
}
