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
    IOptions<JwtOptions> options,
    TimeProvider timeProvider,
    ILogger<SessionService> logger)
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
                await RevokeAsync(session.Id, cancellationToken);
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

    private Task<int> RevokeAsync(Guid sessionId, CancellationToken cancellationToken)
    {
        DateTimeOffset? now = timeProvider.GetUtcNow();
        return dbContext.UserSessions
            .Where(session => session.Id == sessionId && session.RevokedAt == null)
            .ExecuteUpdateAsync(update => update.SetProperty(session => session.RevokedAt, now), cancellationToken);
    }

    [LoggerMessage(LogLevel.Warning, "Refresh token reuse detected; revoking session {SessionId} of user {UserId}")]
    private partial void LogTokenReuse(Guid sessionId, Guid userId);
}
