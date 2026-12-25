using RealTimeChat.Domain.Common;
using RealTimeChat.Domain.Conversations;

namespace RealTimeChat.Application.Conversations;

public static class GroupErrors
{
    public static readonly Error NeedsMembers =
        Error.Validation("groups.needs_members", "Choose at least one other person.");

    public static readonly Error NotAllowed =
        Error.Forbidden("groups.not_allowed", "Your role in this group does not allow this.");

    /// <summary>One of them has blocked the user, or the other way around.</summary>
    public static readonly Error CannotAdd =
        Error.Forbidden("groups.cannot_add", "You cannot add one of these people.");

    public static readonly Error Full =
        Error.Conflict("groups.full", $"A group has up to {Conversation.GroupMaxMembers} members.");

    public static readonly Error MemberNotFound =
        Error.NotFound("groups.member_not_found", "This person is not a member of the group.");

    public static readonly Error OwnerCannotLeave =
        Error.Conflict("groups.owner_cannot_leave", "Make someone else the owner before you leave.");

    public static readonly Error OwnerRole =
        Error.Conflict("groups.owner_role", "The role of the owner cannot be changed.");
}
