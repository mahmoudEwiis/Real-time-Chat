using RealTimeChat.Domain.Common;

namespace RealTimeChat.Application.Conversations;

/// <summary>
/// Manages groups. Everybody can see the members, admins and the owner manage the group, and only
/// the owner decides who is an admin. Nobody can remove someone with the same or a higher role.
/// </summary>
public interface IGroupService
{
    /// <summary>Starts a group with the user as its owner, and tells the members about it.</summary>
    Task<Result<ConversationResponse>> CreateAsync(
        Guid userId,
        CreateGroupRequest request,
        CancellationToken cancellationToken);

    /// <summary>Lists the owner, then the admins, then everybody else.</summary>
    Task<Result<IReadOnlyList<GroupMemberResponse>>> ListMembersAsync(
        Guid userId,
        Guid groupId,
        CancellationToken cancellationToken);

    Task<Result<ConversationResponse>> UpdateAsync(
        Guid userId,
        Guid groupId,
        UpdateGroupRequest request,
        CancellationToken cancellationToken);

    Task<Result> ChangeRoleAsync(
        Guid userId,
        Guid groupId,
        Guid memberId,
        ChangeRoleRequest request,
        CancellationToken cancellationToken);

    /// <summary>The request decides whether new members can read the history. None of it is unread for them.</summary>
    Task<Result> AddMembersAsync(
        Guid userId,
        Guid groupId,
        AddMembersRequest request,
        CancellationToken cancellationToken);

    /// <summary>Removed members lose access at once. Their messages stay.</summary>
    Task<Result> RemoveMemberAsync(
        Guid userId,
        Guid groupId,
        Guid memberId,
        CancellationToken cancellationToken);

    /// <summary>
    /// The owner has to make someone else the owner first. When they are the only one left, the
    /// group is deleted with its messages, because nobody could ever open it again.
    /// </summary>
    Task<Result> LeaveAsync(Guid userId, Guid groupId, CancellationToken cancellationToken);

    /// <summary>Makes another member the owner. The previous owner stays as an admin.</summary>
    Task<Result> TransferOwnershipAsync(
        Guid userId,
        Guid groupId,
        TransferOwnershipRequest request,
        CancellationToken cancellationToken);
}

/// <summary>The user became a member. The conversation itself can be read from the API.</summary>
public sealed record ConversationAddedEvent(Guid ConversationId);

/// <summary>The user is not a member any more, and cannot read the conversation.</summary>
public sealed record ConversationRemovedEvent(Guid ConversationId);

/// <summary>The name or the members changed. The current state can be read from the API.</summary>
public sealed record ConversationChangedEvent(Guid ConversationId);
