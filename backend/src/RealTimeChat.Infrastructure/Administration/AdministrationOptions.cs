namespace RealTimeChat.Infrastructure.Administration;

public sealed class AdministrationOptions
{
    public const string SectionName = "Administration";

    /// <summary>
    /// The user names of all administrators, separated by commas. Everybody else loses the role when
    /// the API starts. Nothing changes if this is not set.
    /// </summary>
    public string? UserNames { get; init; }
}
