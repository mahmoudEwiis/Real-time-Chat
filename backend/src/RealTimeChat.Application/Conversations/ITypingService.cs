namespace RealTimeChat.Application.Conversations;

public interface ITypingService
{
    /// <summary>
    /// Tells the other members that the user is typing. Does nothing when they are not a member.
    /// Nothing is stored: receivers forget it after a few seconds, or when the message arrives.
    /// </summary>
    Task AnnounceAsync(Guid userId, Guid conversationId, CancellationToken cancellationToken);
}

/// <param name="ConversationId">Where the message is being written.</param>
/// <param name="UserId">Who is writing it.</param>
public sealed record TypingEvent(Guid ConversationId, Guid UserId);
