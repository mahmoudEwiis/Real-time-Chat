using Microsoft.EntityFrameworkCore;
using RealTimeChat.Application.Conversations;
using RealTimeChat.Infrastructure.Persistence;

namespace RealTimeChat.Infrastructure.Conversations;

internal sealed class TypingService(ApplicationDbContext dbContext, IChatNotifier notifier) : ITypingService
{
    public async Task AnnounceAsync(Guid userId, Guid conversationId, CancellationToken cancellationToken)
    {
        var blockedIds = dbContext.BlockedEitherWay(userId);
        var memberIds = await dbContext.Conversations
            .Where(conversation => conversation.Id == conversationId
                && (conversation.Name != null
                    || !conversation.Members.Any(member => blockedIds.Contains(member.UserId))))
            .SelectMany(conversation => conversation.Members)
            .Select(member => member.UserId)
            .ToListAsync(cancellationToken);

        if (memberIds.Remove(userId))
        {
            await notifier.TypingAsync(memberIds, new TypingEvent(conversationId, userId));
        }
    }
}
