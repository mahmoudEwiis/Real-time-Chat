using System.ComponentModel.DataAnnotations;

namespace RealTimeChat.Infrastructure.Presence;

public sealed class PresenceOptions
{
    public const string SectionName = "Presence";

    /// <summary>
    /// How long a user without connections still counts as online. Devices connect again after a
    /// short interruption, and whenever their access token expires.
    /// </summary>
    [Range(typeof(TimeSpan), "00:00:00", "00:05:00")]
    public TimeSpan OfflineDelay { get; init; } = TimeSpan.FromSeconds(10);
}
