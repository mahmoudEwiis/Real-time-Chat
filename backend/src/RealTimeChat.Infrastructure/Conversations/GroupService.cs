using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using RealTimeChat.Application.Conversations;
using RealTimeChat.Application.Users;
using RealTimeChat.Domain.Common;
using RealTimeChat.Domain.Conversations;
using RealTimeChat.Infrastructure.Identity;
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

        if (!await ExistAsync(otherIds, cancellationToken))
        {
            return UserErrors.NotFound;
        }

        if (await IsAnyBlockedAsync(userId, otherIds, cancellationToken))
        {
            return GroupErrors.CannotAdd;
        }

        var group = Conversation.StartGroup(request.Name.Trim(), userId, otherIds, timeProvider.GetUtcNow());
        dbContext.Conversations.Add(group);
        dbContext.Messages.Add(
            group.Announce(MessageKind.GroupCreated, userId, otherIds, timeProvider.GetUtcNow()));
        await dbContext.SaveChangesAsync(cancellationToken);

        // It exists now, so tell the others even when the user disconnects at this moment.
        await notifier.ConversationAddedAsync([userId, .. otherIds], new ConversationAddedEvent(group.Id));

        return await conversations.GetAsync(userId, group.Id, CancellationToken.None);
    }

    public async Task<Result<IReadOnlyList<GroupMemberResponse>>> ListMembersAsync(
        Guid userId,
        Guid groupId,
        CancellationToken cancellationToken)
    {
        var members = await dbContext.Conversations
            .Where(group => group.Id == groupId
                && group.Name != null
                && group.Members.Any(member => member.UserId == userId))
            .SelectMany(group => group.Members)
            .Select(member => new GroupMemberResponse(
                dbContext.Users.Where(user => user.Id == member.UserId).Select(UserMappings.ToProfile).First(),
                member.Role,
                member.JoinedAt))
            .ToListAsync(cancellationToken);
        if (members.Count == 0)
        {
            return ConversationErrors.NotFound;
        }

        return members
            .OrderByDescending(member => member.Role)
            .ThenBy(member => member.JoinedAt)
            .ThenBy(member => member.User.DisplayName, StringComparer.OrdinalIgnoreCase)
            .ToList();
    }

    public async Task<Result<ConversationResponse>> UpdateAsync(
        Guid userId,
        Guid groupId,
        UpdateGroupRequest request,
        CancellationToken cancellationToken)
    {
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        var group = await LockAsync(groupId, cancellationToken);
        if (FindMember(group, userId) is not { } user)
        {
            return ConversationErrors.NotFound;
        }

        if (!user.CanManageGroup)
        {
            return GroupErrors.NotAllowed;
        }

        var name = request.Name.Trim();
        if (group!.Name != name)
        {
            group.Rename(name);
            await AnnounceAsync(group, MessageKind.GroupRenamed, userId, [], transaction, cancellationToken);
        }

        return await conversations.GetAsync(userId, groupId, CancellationToken.None);
    }

    public async Task<Result> ChangeRoleAsync(
        Guid userId,
        Guid groupId,
        Guid memberId,
        ChangeRoleRequest request,
        CancellationToken cancellationToken)
    {
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        var group = await LockAsync(groupId, cancellationToken);
        if (FindMember(group, userId) is not { } user)
        {
            return ConversationErrors.NotFound;
        }

        if (!user.CanChangeRoles)
        {
            return GroupErrors.NotAllowed;
        }

        if (FindMember(group, memberId) is not { } member)
        {
            return GroupErrors.MemberNotFound;
        }

        if (member.Role is MemberRole.Owner)
        {
            return GroupErrors.OwnerRole;
        }

        var role = request.Role!.Value;
        if (member.Role != role)
        {
            member.ChangeRole(role);
            var kind = role is MemberRole.Admin ? MessageKind.AdminAdded : MessageKind.AdminRemoved;
            await AnnounceAsync(group!, kind, userId, [memberId], transaction, cancellationToken);
        }

        return Result.Success();
    }

    public async Task<Result> AddMembersAsync(
        Guid userId,
        Guid groupId,
        AddMembersRequest request,
        CancellationToken cancellationToken)
    {
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        var group = await LockAsync(groupId, cancellationToken);
        if (FindMember(group, userId) is not { } user)
        {
            return ConversationErrors.NotFound;
        }

        if (!user.CanManageGroup)
        {
            return GroupErrors.NotAllowed;
        }

        var newIds = request.MemberIds.Except(group!.Members.Select(member => member.UserId)).ToList();
        if (newIds.Count == 0)
        {
            return Result.Success();
        }

        if (group.Members.Count + newIds.Count > Conversation.GroupMaxMembers)
        {
            return GroupErrors.Full;
        }

        if (!await ExistAsync(newIds, cancellationToken))
        {
            return UserErrors.NotFound;
        }

        if (await IsAnyBlockedAsync(userId, newIds, cancellationToken))
        {
            return GroupErrors.CannotAdd;
        }

        group.AddMembers(newIds, request.ShareHistory, timeProvider.GetUtcNow());
        await AnnounceAsync(group, MessageKind.MembersAdded, userId, newIds, transaction, cancellationToken);

        return Result.Success();
    }

    public async Task<Result> RemoveMemberAsync(
        Guid userId,
        Guid groupId,
        Guid memberId,
        CancellationToken cancellationToken)
    {
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        var group = await LockAsync(groupId, cancellationToken);
        if (FindMember(group, userId) is not { } user)
        {
            return ConversationErrors.NotFound;
        }

        if (!user.CanManageGroup)
        {
            return GroupErrors.NotAllowed;
        }

        if (FindMember(group, memberId) is not { } member)
        {
            return GroupErrors.MemberNotFound;
        }

        if (!user.CanRemove(member))
        {
            return GroupErrors.NotAllowed;
        }

        group!.RemoveMember(member);
        await AnnounceAsync(group, MessageKind.MemberRemoved, userId, [memberId], transaction, cancellationToken);
        await notifier.ConversationRemovedAsync([memberId], new ConversationRemovedEvent(groupId));

        return Result.Success();
    }

    public async Task<Result> LeaveAsync(Guid userId, Guid groupId, CancellationToken cancellationToken)
    {
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        var group = await LockAsync(groupId, cancellationToken);
        if (FindMember(group, userId) is not { } user)
        {
            return ConversationErrors.NotFound;
        }

        if (group!.Members.Count == 1)
        {
            dbContext.Conversations.Remove(group);
            await dbContext.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
        }
        else if (user.Role is MemberRole.Owner)
        {
            return GroupErrors.OwnerCannotLeave;
        }
        else
        {
            group.RemoveMember(user);
            await AnnounceAsync(group, MessageKind.MemberLeft, userId, [], transaction, cancellationToken);
        }

        // The user can have the group open on other devices.
        await notifier.ConversationRemovedAsync([userId], new ConversationRemovedEvent(groupId));

        return Result.Success();
    }

    public async Task<Result> TransferOwnershipAsync(
        Guid userId,
        Guid groupId,
        TransferOwnershipRequest request,
        CancellationToken cancellationToken)
    {
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        var group = await LockAsync(groupId, cancellationToken);
        if (FindMember(group, userId) is not { } user)
        {
            return ConversationErrors.NotFound;
        }

        if (user.Role is not MemberRole.Owner)
        {
            return GroupErrors.NotAllowed;
        }

        if (FindMember(group, request.UserId) is not { } newOwner)
        {
            return GroupErrors.MemberNotFound;
        }

        if (newOwner != user)
        {
            user.HandOwnershipTo(newOwner);
            await AnnounceAsync(
                group!, MessageKind.OwnerChanged, userId, [newOwner.UserId], transaction, cancellationToken);
        }

        return Result.Success();
    }

    private async Task<bool> ExistAsync(List<Guid> userIds, CancellationToken cancellationToken) =>
        await dbContext.Users.CountAsync(user => userIds.Contains(user.Id), cancellationToken) == userIds.Count;

    private Task<bool> IsAnyBlockedAsync(Guid userId, List<Guid> otherIds, CancellationToken cancellationToken) =>
        dbContext.BlockedEitherWay(userId).AnyAsync(id => otherIds.Contains(id), cancellationToken);

    private static ConversationMember? FindMember(Conversation? group, Guid userId) =>
        group?.Members.SingleOrDefault(member => member.UserId == userId);

    /// <summary>
    /// Loads a group and makes other changes to it wait, so nobody acts with a role that they are
    /// losing at this moment. Returns null for a direct conversation.
    /// </summary>
    private async Task<Conversation?> LockAsync(Guid groupId, CancellationToken cancellationToken)
    {
        var group = await dbContext.Conversations
            .FromSql($"SELECT * FROM conversations WHERE id = {groupId} FOR UPDATE")
            .Where(conversation => conversation.Name != null)
            .SingleOrDefaultAsync(cancellationToken);
        if (group is not null)
        {
            // A separate query, because the first one would see the members from before it had to wait.
            await dbContext.Entry(group).Collection(item => item.Members).LoadAsync(cancellationToken);
        }

        return group;
    }

    /// <summary>Saves a change to the group with a message about it, and tells the members.</summary>
    private async Task AnnounceAsync(
        Conversation group,
        MessageKind kind,
        Guid userId,
        IReadOnlyList<Guid> affectedUserIds,
        IDbContextTransaction transaction,
        CancellationToken cancellationToken)
    {
        var message = group.Announce(kind, userId, affectedUserIds, timeProvider.GetUtcNow());
        dbContext.Messages.Add(message);
        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        // It is saved now, so tell the others even when the user disconnects at this moment.
        var response = await dbContext.Messages
            .Where(item => item.Id == message.Id)
            .Select(MessageMappings.ToResponse(dbContext, userId))
            .SingleAsync(CancellationToken.None);
        var memberIds = group.Members.Select(member => member.UserId).ToList();
        if (kind is MessageKind.MembersAdded)
        {
            // First, so that new members know the conversation before its message arrives.
            await notifier.ConversationAddedAsync(affectedUserIds, new ConversationAddedEvent(group.Id));
        }

        await notifier.ConversationChangedAsync(memberIds, new ConversationChangedEvent(group.Id));
        await notifier.MessageSentAsync(memberIds, response);
    }
}
