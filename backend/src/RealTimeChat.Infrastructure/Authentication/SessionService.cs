using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using RealTimeChat.Application.Authentication;
using RealTimeChat.Domain.Authentication;
using RealTimeChat.Domain.Common;
using RealTimeChat.Infrastructure.Persistence;

namespace RealTimeChat.Infrastructure.Authentication;

internal sealed record IssuedRefreshToken(Guid UserId, Guid SessionId, string Value, DateTimeOffset ExpiresAt);

internal sealed partial class SessionService(
    ApplicationDbContext dbContext,
    ILiveSessions liveSessions,
    IOptions<JwtOptions> options,
    TimeProvider timeProvider,
    ILogger<SessionService> logger) : ISessionService
{
    private TimeSpan Lifetime => TimeSpan.FromDays(options.Value.RefreshTokenDays);

    public async Task<IssuedRefreshToken> StartAsync(Guid userId, string? userAgent, CancellationToken cancellationToken)
    {
        var now = timeProvider.GetUtcNow();
        await dbContext.UserSessions
            .Where(session => session.UserId == userId && session.ExpiresAt <= now)
            .ExecuteDeleteAsync(cancellationToken);

        var token = RefreshToken.Create(Guid.CreateVersion7());
        var session = UserSession.Start(token.SessionId, userId, token.Hash, userAgent, now, Lifetime);
        dbContext.UserSessions.Add(session);
        await dbContext.SaveChangesAsync(cancellationToken);

        return new IssuedRefreshToken(userId, session.Id, token.Value, session.ExpiresAt);
    }

    public async Task<Result<IssuedRefreshToken>> RotateAsync(string? value, CancellationToken cancellationToken)
    {
        if (!RefreshToken.TryParse(value, out var token)
            || await dbContext.UserSessions.FindAsync([token.SessionId], cancellationToken) is not { } session)
        {
            return AuthErrors.InvalidRefreshToken;
        }

        var now = timeProvider.GetUtcNow();
        switch (session.Check(token.Hash, now))
        {
            case RefreshTokenStatus.Valid:
                break;
            case RefreshTokenStatus.JustRotated:
                return AuthErrors.RefreshInProgress;
            case RefreshTokenStatus.Reused:
                LogTokenReuse(session.Id, session.UserId);
                await RevokeAsync(ActiveSessions(session.UserId).Where(active => active.Id == session.Id), cancellationToken);
                return AuthErrors.InvalidRefreshToken;
            default:
                return AuthErrors.InvalidRefreshToken;
        }

        var next = RefreshToken.Create(session.Id);
        session.Rotate(next.Hash, now, Lifetime);

        try
        {
            await dbContext.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            return AuthErrors.RefreshInProgress;
        }

        return new IssuedRefreshToken(session.UserId, session.Id, next.Value, session.ExpiresAt);
    }

    public Task<bool> IsActiveAsync(Guid userId, Guid sessionId, CancellationToken cancellationToken) =>
        // A login that was already running can start a session after all others of the user have ended.
        ActiveSessions(userId).AnyAsync(
            session => session.Id == sessionId
                && dbContext.Users.Any(user => user.Id == userId && user.SuspendedAt == null),
            cancellationToken);

    public async Task<IReadOnlyList<SessionResponse>> ListAsync(
        Guid userId,
        Guid currentSessionId,
        CancellationToken cancellationToken) =>
        await ActiveSessions(userId)
            .OrderByDescending(session => session.LastUsedAt)
            .Select(session => new SessionResponse(
                session.Id,
                session.UserAgent,
                session.CreatedAt,
                session.LastUsedAt,
                session.Id == currentSessionId))
            .ToListAsync(cancellationToken);

    public async Task<Result> RevokeAsync(Guid userId, Guid sessionId, CancellationToken cancellationToken)
    {
        var revoked = await RevokeAsync(
            ActiveSessions(userId).Where(session => session.Id == sessionId), cancellationToken);

        return revoked > 0 ? Result.Success() : AuthErrors.SessionNotFound;
    }

    public Task RevokeOthersAsync(Guid userId, Guid currentSessionId, CancellationToken cancellationToken) =>
        RevokeAsync(ActiveSessions(userId).Where(session => session.Id != currentSessionId), cancellationToken);

    public Task RevokeAllAsync(Guid userId, CancellationToken cancellationToken) =>
        RevokeAsync(ActiveSessions(userId), cancellationToken);

    public async Task LogoutAsync(string? refreshToken, CancellationToken cancellationToken)
    {
        if (RefreshToken.TryParse(refreshToken, out var token))
        {
            await RevokeAsync(
                dbContext.UserSessions.Where(session => session.Id == token.SessionId
                    && session.RevokedAt == null
                    && (session.TokenHash == token.Hash || session.PreviousTokenHash == token.Hash)),
                cancellationToken);
        }
    }

    private IQueryable<UserSession> ActiveSessions(Guid userId)
    {
        var now = timeProvider.GetUtcNow();
        return dbContext.UserSessions.Where(session =>
            session.UserId == userId && session.RevokedAt == null && session.ExpiresAt > now);
    }

    private async Task<int> RevokeAsync(IQueryable<UserSession> sessions, CancellationToken cancellationToken)
    {
        var ids = await sessions.Select(session => session.Id).ToListAsync(cancellationToken);
        if (ids.Count == 0)
        {
            return 0;
        }

        DateTimeOffset? now = timeProvider.GetUtcNow();
        var revoked = await dbContext.UserSessions
            .Where(session => ids.Contains(session.Id) && session.RevokedAt == null)
            .ExecuteUpdateAsync(update => update.SetProperty(session => session.RevokedAt, now), cancellationToken);

        liveSessions.Close(ids);
        return revoked;
    }

    [LoggerMessage(LogLevel.Warning, "Refresh token reuse detected; revoking session {SessionId} of user {UserId}")]
    private partial void LogTokenReuse(Guid sessionId, Guid userId);
}
