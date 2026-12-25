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

    public DateTimeOffset JoinedAt { get; private set; }

    /// <summary>Every message up to this number has reached one of the user's devices.</summary>
    public long DeliveredNumber { get; private set; }

    /// <summary>Every message up to this number has been read. Never higher than what was delivered.</summary>
    public long ReadNumber { get; private set; }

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
