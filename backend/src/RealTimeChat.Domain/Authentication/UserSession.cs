using RealTimeChat.Domain.Common;

namespace RealTimeChat.Domain.Authentication;

public enum RefreshTokenStatus
{
    /// <summary>The token is the current one and can be exchanged.</summary>
    Valid,

    /// <summary>The token was exchanged moments ago, typically by another tab of the same browser.</summary>
    JustRotated,

    /// <summary>An old token came back, so it may have been stolen.</summary>
    Reused,

    /// <summary>The session has expired or was revoked.</summary>
    Inactive,
}

/// <summary>A signed-in device. It accepts one refresh token at a time, which changes on every use.</summary>
public sealed class UserSession : Entity
{
    public const int UserAgentMaxLength = 256;

    public static readonly TimeSpan RotationGracePeriod = TimeSpan.FromSeconds(10);

    private UserSession()
    {
    }

    public Guid UserId { get; private set; }

    public string TokenHash { get; private set; } = null!;

    public string? PreviousTokenHash { get; private set; }

    public string? UserAgent { get; private set; }

    public DateTimeOffset CreatedAt { get; private set; }

    public DateTimeOffset LastUsedAt { get; private set; }

    public DateTimeOffset ExpiresAt { get; private set; }

    public DateTimeOffset? RevokedAt { get; private set; }

    public static UserSession Start(
        Guid id,
        Guid userId,
        string tokenHash,
        string? userAgent,
        DateTimeOffset now,
        TimeSpan lifetime) => new()
        {
            Id = id,
            UserId = userId,
            TokenHash = tokenHash,
            UserAgent = userAgent?.Length > UserAgentMaxLength ? userAgent[..UserAgentMaxLength] : userAgent,
            CreatedAt = now,
            LastUsedAt = now,
            ExpiresAt = now + lifetime,
        };

    public RefreshTokenStatus Check(string tokenHash, DateTimeOffset now)
    {
        if (RevokedAt is not null || ExpiresAt <= now)
        {
            return RefreshTokenStatus.Inactive;
        }

        if (tokenHash == TokenHash)
        {
            return RefreshTokenStatus.Valid;
        }

        return tokenHash == PreviousTokenHash && now - LastUsedAt <= RotationGracePeriod
            ? RefreshTokenStatus.JustRotated
            : RefreshTokenStatus.Reused;
    }

    public void Rotate(string newTokenHash, DateTimeOffset now, TimeSpan lifetime)
    {
        PreviousTokenHash = TokenHash;
        TokenHash = newTokenHash;
        LastUsedAt = now;
        ExpiresAt = now + lifetime;
    }
}
