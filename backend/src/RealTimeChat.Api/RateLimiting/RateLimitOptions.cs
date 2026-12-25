using System.ComponentModel.DataAnnotations;

namespace RealTimeChat.Api.RateLimiting;

public sealed class RateLimitOptions
{
    public const string SectionName = "RateLimiting";

    /// <summary>Login and registration attempts per minute from one address.</summary>
    [Range(1, int.MaxValue)]
    public int CredentialsPerMinute { get; init; } = 10;

    /// <summary>Refresh and logout requests per minute from one address.</summary>
    [Range(1, int.MaxValue)]
    public int SessionPerMinute { get; init; } = 60;
}
