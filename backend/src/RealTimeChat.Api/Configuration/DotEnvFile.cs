namespace RealTimeChat.Api.Configuration;

/// <summary>
/// Reads settings from a .env file into the environment, for development only. Servers and
/// containers set real environment variables, and those always win over the file.
/// </summary>
internal static class DotEnvFile
{
    private const string FileName = ".env";

    /// <summary>Loads the nearest file, starting here and continuing in the parent folders of the repository.</summary>
    public static void LoadForDevelopment()
    {
        if (Environment.GetEnvironmentVariable("ASPNETCORE_ENVIRONMENT") != Environments.Development
            || Find(new DirectoryInfo(Directory.GetCurrentDirectory())) is not { } path)
        {
            return;
        }

        foreach (var (name, value) in Parse(File.ReadLines(path)))
        {
            if (Environment.GetEnvironmentVariable(name) is null)
            {
                Environment.SetEnvironmentVariable(name, value);
            }
        }
    }

    /// <summary>Settings without a value are skipped, so a copied example does not hide user secrets.</summary>
    internal static IEnumerable<KeyValuePair<string, string>> Parse(IEnumerable<string> lines)
    {
        foreach (var line in lines.Select(line => line.Trim()))
        {
            // Values such as connection strings contain more of these, so only the first one counts.
            var separator = line.IndexOf('=', StringComparison.Ordinal);
            if (line.StartsWith('#') || separator < 1)
            {
                continue;
            }

            var value = Unquote(line[(separator + 1)..].Trim());
            if (value.Length > 0)
            {
                yield return new(line[..separator].TrimEnd(), value);
            }
        }
    }

    private static string? Find(DirectoryInfo? directory)
    {
        for (; directory is not null; directory = directory.Parent)
        {
            var path = Path.Combine(directory.FullName, FileName);
            if (File.Exists(path))
            {
                return path;
            }

            // Files outside the repository belong to something else.
            if (Path.Exists(Path.Combine(directory.FullName, ".git")))
            {
                return null;
            }
        }

        return null;
    }

    private static string Unquote(string value) =>
        value.Length >= 2 && value[0] is '"' or '\'' && value[^1] == value[0] ? value[1..^1] : value;
}
