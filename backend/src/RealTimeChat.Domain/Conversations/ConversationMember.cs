namespace RealTimeChat.Domain.Conversations;

/// <summary>Someone's membership of a conversation. A user can only be a member once.</summary>
public sealed class ConversationMember
{
    internal ConversationMember(Guid conversationId, Guid userId, DateTimeOffset joinedAt)
    {
        ConversationId = conversationId;
        UserId = userId;
        JoinedAt = joinedAt;
    }

    public Guid ConversationId { get; private set; }

    public Guid UserId { get; private set; }

    public DateTimeOffset JoinedAt { get; private set; }
}
