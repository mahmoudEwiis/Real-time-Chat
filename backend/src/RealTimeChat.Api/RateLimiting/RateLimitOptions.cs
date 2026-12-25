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

    /// <summary>All requests per minute from one user. A busy group causes several for each message.</summary>
    [Range(1, int.MaxValue)]
    public int RequestsPerMinute { get; init; } = 600;

    /// <summary>Messages per minute from one user.</summary>
    [Range(1, int.MaxValue)]
    public int MessagesPerMinute { get; init; } = 60;

    /// <summary>User searches per minute from one user.</summary>
    [Range(1, int.MaxValue)]
    public int SearchesPerMinute { get; init; } = 60;

    /// <summary>Conversations opened or created, and changes to groups, per minute from one user.</summary>
    [Range(1, int.MaxValue)]
    public int ConversationChangesPerMinute { get; init; } = 30;

    /// <summary>Files uploaded for messages per minute from one user.</summary>
    [Range(1, int.MaxValue)]
    public int AttachmentsPerMinute { get; init; } = 30;

    /// <summary>Profile pictures uploaded per minute from one user. Decoding an image takes a lot of memory.</summary>
    [Range(1, int.MaxValue)]
    public int UploadsPerMinute { get; init; } = 10;

    /// <summary>Messages and people reported per minute from one user.</summary>
    [Range(1, int.MaxValue)]
    public int ReportsPerMinute { get; init; } = 10;
}
