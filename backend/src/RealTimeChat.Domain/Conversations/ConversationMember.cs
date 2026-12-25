namespace RealTimeChat.Domain.Conversations;

/// <summary>Someone's membership of a conversation. A user can only be a member once.</summary>
public sealed class ConversationMember
{
    internal ConversationMember(Guid conversationId, Guid userId, MemberRole role, DateTimeOffset joinedAt)
    {
        ConversationId = conversationId;
        UserId = userId;
        Role = role;
        JoinedAt = joinedAt;
    }

    public Guid ConversationId { get; private set; }

    public Guid UserId { get; private set; }

    public MemberRole Role { get; private set; }

    /// <summary>Whether they may change the group itself.</summary>
    public bool CanManageGroup => Role is MemberRole.Admin or MemberRole.Owner;

    /// <summary>Whether they may decide who is an admin.</summary>
    public bool CanChangeRoles => Role is MemberRole.Owner;

    /// <summary>Whether they may remove someone. This needs a higher role than the other one has.</summary>
    public bool CanRemove(ConversationMember other) => CanManageGroup && Role > other.Role;

    public DateTimeOffset JoinedAt { get; private set; }

    /// <summary>Messages up to this number were written before the user joined, and are not shown to them.</summary>
    public long HiddenUpToNumber { get; private set; }

    /// <summary>Every message up to this number has reached one of the user's devices.</summary>
    public long DeliveredNumber { get; private set; }

    /// <summary>Every message up to this number has been read. Never higher than what was delivered.</summary>
    public long ReadNumber { get; private set; }

    /// <summary>A group always has one owner, so that role can neither be given nor taken here.</summary>
    public void ChangeRole(MemberRole role)
    {
        if (Role is MemberRole.Owner || role is MemberRole.Owner)
        {
            throw new InvalidOperationException("The owner of a group cannot be changed like other roles.");
        }

        Role = role;
    }

    /// <summary>Makes another member the owner. The previous owner stays as an admin.</summary>
    public void HandOwnershipTo(ConversationMember other)
    {
        if (Role is not MemberRole.Owner || other == this || other.ConversationId != ConversationId)
        {
            throw new InvalidOperationException("Only the owner can make another member of the group the owner.");
        }

        (Role, other.Role) = (MemberRole.Admin, MemberRole.Owner);
    }

    /// <summary>
    /// Counts what was written before the user joined as read, so they do not start with a long list
    /// of unread messages, and hides it unless the history is shared.
    /// </summary>
    internal void SkipHistory(long lastMessageNumber, bool shareHistory)
    {
        (DeliveredNumber, ReadNumber) = (lastMessageNumber, lastMessageNumber);
        HiddenUpToNumber = shareHistory ? 0 : lastMessageNumber;
    }

    /// <summary>
    /// Moves both numbers forward, but never back and never past the newest message.
    /// Returns whether anything changed.
    /// </summary>
    public bool Acknowledge(long deliveredNumber, long readNumber, long lastMessageNumber)
    {
        var read = Math.Max(ReadNumber, Math.Min(readNumber, lastMessageNumber));
        var delivered = Math.Max(Math.Max(DeliveredNumber, read), Math.Min(deliveredNumber, lastMessageNumber));
        if (read == ReadNumber && delivered == DeliveredNumber)
        {
            return false;
        }

        (DeliveredNumber, ReadNumber) = (delivered, read);
        return true;
    }
}
