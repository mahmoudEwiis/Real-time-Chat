using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace RealTimeChat.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddMessageSearch : Migration
    {
        // Every character of the first text becomes the one at the same place in the second. The rest
        // of the first text is removed.
        private const string Letters =
            "\u0622\u0623\u0625\u0671" // Forms of alef
            + "\u0629\u0649\u06CC\u06A9" // Teh marbuta, alef maksura, and Persian yeh and kaf
            + "\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669" // Arabic digits
            + "\u06F0\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7\u06F8\u06F9"; // Persian digits

        private const string Replacements =
            "\u0627\u0627\u0627\u0627" // Alef
            + "\u0647\u064A\u064A\u0643" // Heh, yeh, yeh and kaf
            + "0123456789"
            + "0123456789";

        // Tatweel, which stretches words, and the marks above and below letters.
        private const string Ignored = "\u0640\u064B\u064C\u064D\u064E\u064F\u0650\u0651\u0652\u0653\u0654\u0655\u0670";

        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Changing this function does not change the texts that are already stored. Define one with
            // another name instead, and let the column use that.
            migrationBuilder.Sql($"""
                CREATE FUNCTION normalize_for_search(value text) RETURNS text
                LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
                RETURN translate(lower(normalize(value, NFC)), '{Letters}{Ignored}', '{Replacements}');
                """);

            migrationBuilder.AddColumn<string>(
                name: "search_text",
                table: "messages",
                type: "text",
                nullable: true,
                computedColumnSql: "normalize_for_search(body)",
                stored: true);

            migrationBuilder.CreateIndex(
                name: "ix_messages_search_text",
                table: "messages",
                column: "search_text")
                .Annotation("Npgsql:IndexMethod", "gin")
                .Annotation("Npgsql:IndexOperators", new[] { "gin_trgm_ops" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "ix_messages_search_text",
                table: "messages");

            migrationBuilder.DropColumn(
                name: "search_text",
                table: "messages");

            migrationBuilder.Sql("DROP FUNCTION normalize_for_search(text);");
        }
    }
}
