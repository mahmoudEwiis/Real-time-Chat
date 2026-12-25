using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using RealTimeChat.Application.Conversations;
using RealTimeChat.Application.Presence;
using RealTimeChat.Infrastructure.Persistence;

namespace RealTimeChat.Infrastructure.Presence;

/// <summary>
/// Stores when users were last seen, and tells the people they talk to. It handles one change at a
/// time, so nobody is told that a user left after they came back.
/// </summary>
internal sealed partial class PresenceWorker(
    PresenceTracker tracker,
    IServiceScopeFactory scopeFactory,
    IChatNotifier notifier,
    TimeProvider timeProvider,
    ILogger<PresenceWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        try
        {
            await foreach (var change in tracker.Changes.ReadAllAsync(stoppingToken))
            {
                try
                {
                    await HandleAsync(change, stoppingToken);
                }
                catch (Exception exception) when (exception is not OperationCanceledException)
                {
                    // The next change must still be handled, for example after the database was restarted.
                    LogFailure(exception, change.UserId);
                }
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            // The server waits for this method before it disposes the services that are used here.
            await SaveOnlineUsersAsync();
        }
    }

    /// <summary>Everybody goes offline together with the server.</summary>
    private async Task SaveOnlineUsersAsync()
    {
        var userIds = tracker.GetOnlineUsers();
        if (userIds.Count == 0)
        {
            return;
        }

        try
        {
            await using var scope = scopeFactory.CreateAsyncScope();
            var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            await SaveLastSeenAsync(dbContext, userIds, timeProvider.GetUtcNow(), CancellationToken.None);
        }
        catch (Exception exception)
        {
            LogShutdownFailure(exception, userIds.Count);
        }
    }

    private async Task HandleAsync(PresenceChange change, CancellationToken cancellationToken)
    {
        await using var scope = scopeFactory.CreateAsyncScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        // Also stored when they come, in case the server stops without a chance to do it.
        await SaveLastSeenAsync(dbContext, [change.UserId], change.At, cancellationToken);

        var blockedIds = dbContext.BlockedEitherWay(change.UserId);
        var partnerIds = await dbContext.Conversations
            .Where(conversation => conversation.Members.Any(member => member.UserId == change.UserId))
            .SelectMany(conversation => conversation.Members)
            .Select(member => member.UserId)
            .Where(id => id != change.UserId && !blockedIds.Contains(id))
            .Distinct()
            .ToListAsync(cancellationToken);

        var presence = new PresenceResponse(change.IsOnline, change.IsOnline ? null : change.At);
        await notifier.PresenceChangedAsync(partnerIds, new PresenceChangedEvent(change.UserId, presence));
    }

    private static Task<int> SaveLastSeenAsync(
        ApplicationDbContext dbContext,
        IReadOnlyCollection<Guid> userIds,
        DateTimeOffset at,
        CancellationToken cancellationToken) =>
        dbContext.Users
            .Where(user => userIds.Contains(user.Id))
            .ExecuteUpdateAsync(user => user.SetProperty(item => item.LastSeenAt, at), cancellationToken);

    [LoggerMessage(LogLevel.Error, "Could not handle the presence change of user {UserId}")]
    private partial void LogFailure(Exception exception, Guid userId);

    [LoggerMessage(LogLevel.Error, "Could not store when {Count} online users were last seen")]
    private partial void LogShutdownFailure(Exception exception, int count);
}
