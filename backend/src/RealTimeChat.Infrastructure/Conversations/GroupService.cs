using Microsoft.EntityFrameworkCore;
using RealTimeChat.Application.Conversations;
using RealTimeChat.Application.Users;
using RealTimeChat.Domain.Common;
using RealTimeChat.Domain.Conversations;
using RealTimeChat.Infrastructure.Persistence;

namespace RealTimeChat.Infrastructure.Conversations;

internal sealed class GroupService(
    ApplicationDbContext dbContext,
    IConversationService conversations,
    IChatNotifier notifier,
    TimeProvider timeProvider) : IGroupService
{
    public async Task<Result<ConversationResponse>> CreateAsync(
        Guid userId,
        CreateGroupRequest request,
        CancellationToken cancellationToken)
    {
        var otherIds = request.MemberIds.Where(id => id != userId).Distinct().ToList();
        if (otherIds.Count == 0)
        {
            return GroupErrors.NeedsMembers;
        }

        if (await dbContext.Users.CountAsync(user => otherIds.Contains(user.Id), cancellationToken) != otherIds.Count)
        {
            return UserErrors.NotFound;
        }

        var group = Conversation.StartGroup(request.Name.Trim(), userId, otherIds, timeProvider.GetUtcNow());
        dbContext.Conversations.Add(group);
        await dbContext.SaveChangesAsync(cancellationToken);

        // It exists now, so tell the others even when the user disconnects at this moment.
        await notifier.ConversationAddedAsync([userId, .. otherIds], new ConversationAddedEvent(group.Id));

        return await conversations.GetAsync(userId, group.Id, CancellationToken.None);
    }
}
