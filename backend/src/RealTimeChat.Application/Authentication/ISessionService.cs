using RealTimeChat.Domain.Common;

namespace RealTimeChat.Application.Authentication;

/// <summary>Lets users see and end their sessions. The tokens of an ended session stop working at once.</summary>
public interface ISessionService
{
    /// <summary>Whether the session exists, belongs to the user, and has not ended. False for suspended users.</summary>
    Task<bool> IsActiveAsync(Guid userId, Guid sessionId, CancellationToken cancellationToken);

    Task<IReadOnlyList<SessionResponse>> ListAsync(Guid userId, Guid currentSessionId, CancellationToken cancellationToken);

    Task<Result> RevokeAsync(Guid userId, Guid sessionId, CancellationToken cancellationToken);

    Task RevokeOthersAsync(Guid userId, Guid currentSessionId, CancellationToken cancellationToken);

    /// <summary>Ends the session that owns the token, if there is one.</summary>
    Task LogoutAsync(string? refreshToken, CancellationToken cancellationToken);
}

public sealed record SessionResponse(
    Guid Id,
    string? UserAgent,
    DateTimeOffset CreatedAt,
    DateTimeOffset LastUsedAt,
    bool IsCurrent);
