using Microsoft.EntityFrameworkCore;
using RealTimeChat.Application.Conversations;
using RealTimeChat.Application.Users;
using RealTimeChat.Domain.Common;
using RealTimeChat.Domain.Conversations;
using RealTimeChat.Infrastructure.Persistence;

namespace RealTimeChat.Infrastructure.Identity;

internal sealed class BlockService(
    ApplicationDbContext dbContext,
    IChatNotifier notifier,
    TimeProvider timeProvider) : IBlockService
{
    public async Task<IReadOnlyList<UserProfileResponse>> ListAsync(Guid userId, CancellationToken cancellationToken) =>
        await dbContext.UserBlocks
            .Where(block => block.BlockerId == userId)
            .OrderByDescending(block => block.BlockedAt)
            .Join(dbContext.Users, block => block.BlockedId, user => user.Id, (_, user) => user)
            .Select(UserMappings.ToProfile)
            .ToListAsync(cancellationToken);

    public async Task<Result> BlockAsync(Guid userId, Guid otherUserId, CancellationToken cancellationToken)
    {
        if (userId == otherUserId)
        {
            return UserErrors.CannotBlockSelf;
        }

        if (!await dbContext.Users.AnyAsync(user => user.Id == otherUserId, cancellationToken))
        {
            return UserErrors.NotFound;
        }

        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        // Messages that are being sent come first. Later ones wait, and then find the block.
        var directKey = Conversation.CreateDirectKey(userId, otherUserId);
        await dbContext.Database.ExecuteSqlAsync(
            $"SELECT 1 FROM conversations WHERE direct_key = {directKey} FOR UPDATE", cancellationToken);
        var added = await dbContext.Database.ExecuteSqlAsync(
            $"""
            INSERT INTO user_blocks (blocker_id, blocked_id, blocked_at)
            VALUES ({userId}, {otherUserId}, {timeProvider.GetUtcNow()})
            ON CONFLICT DO NOTHING
            """,
            cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        if (added > 0)
        {
            await TellBothAsync(userId, otherUserId);
        }

        return Result.Success();
    }

    public async Task UnblockAsync(Guid userId, Guid otherUserId, CancellationToken cancellationToken)
    {
        var removed = await dbContext.UserBlocks
            .Where(block => block.BlockerId == userId && block.BlockedId == otherUserId)
            .ExecuteDeleteAsync(cancellationToken);

        if (removed > 0)
        {
            await TellBothAsync(userId, otherUserId);
        }
    }

    /// <summary>Open conversations show at once whether it is possible to write.</summary>
    private async Task TellBothAsync(Guid userId, Guid otherUserId)
    {
        var directKey = Conversation.CreateDirectKey(userId, otherUserId);
        var conversation = await dbContext.Conversations
            .Where(item => item.DirectKey == directKey)
            .Select(item => new { item.Id, item.LastMessageNumber })
            .SingleOrDefaultAsync(CancellationToken.None);
        if (conversation is null)
        {
            return;
        }

        // Nobody learns that someone opened a conversation with them but wrote nothing.
        Guid[] userIds = conversation.LastMessageNumber > 0 ? [userId, otherUserId] : [userId];
        await notifier.ConversationChangedAsync(userIds, new ConversationChangedEvent(conversation.Id));
    }
}
