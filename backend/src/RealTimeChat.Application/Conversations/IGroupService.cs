using RealTimeChat.Domain.Common;

namespace RealTimeChat.Application.Conversations;

/// <summary>
/// Manages groups. Everybody can see the members, admins and the owner manage the group, and only
/// the owner decides who is an admin.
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
}

/// <summary>The user became a member. The conversation itself can be read from the API.</summary>
public sealed record ConversationAddedEvent(Guid ConversationId);

/// <summary>The name or the members changed. The current state can be read from the API.</summary>
public sealed record ConversationChangedEvent(Guid ConversationId);
