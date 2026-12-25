namespace RealTimeChat.Infrastructure.Persistence;

/// <summary>Helps to find texts that contain other texts.</summary>
internal static class SearchText
{
    public const string FunctionName = "normalize_for_search";

    public const string LikeEscape = "\\";

    /// <summary>
    /// Removes differences that people do not care about when they search: case, Arabic marks, and
    /// letters that are often confused, like the forms of alef. Only for queries; a migration
    /// defines it in the database.
    /// </summary>
    public static string Normalize(string text) =>
        throw new NotSupportedException("This is only translated to SQL.");

    /// <summary>
    /// A LIKE pattern for everything that contains the text. "%" and "_" are ordinary characters in
    /// it; user names often contain underscores.
    /// </summary>
    public static string Containing(string text) =>
        $"%{text
            .Replace(LikeEscape, LikeEscape + LikeEscape, StringComparison.Ordinal)
            .Replace("%", LikeEscape + "%", StringComparison.Ordinal)
            .Replace("_", LikeEscape + "_", StringComparison.Ordinal)}%";
}
