using RealTimeChat.Application.Common;
using RealTimeChat.Domain.Common;

namespace RealTimeChat.Application.Conversations;

public interface IConversationService
{
    /// <summary>Returns the conversation between two users, and starts it when they have none.</summary>
    Task<Result<ConversationResponse>> OpenDirectAsync(
        Guid userId,
        Guid otherUserId,
        CancellationToken cancellationToken);

    Task<Result<ConversationResponse>> GetAsync(Guid userId, Guid conversationId, CancellationToken cancellationToken);

    /// <summary>
    /// Lists the user's conversations, the most recently active first. Empty direct ones are left
    /// out, so nobody sees that someone opened a conversation with them but wrote nothing.
    /// </summary>
    Task<CursorPage<ConversationResponse>> ListAsync(
        Guid userId,
        ListConversationsRequest request,
        CancellationToken cancellationToken);
}
