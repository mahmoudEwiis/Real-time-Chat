using RealTimeChat.Application.Common;
using RealTimeChat.Domain.Common;

namespace RealTimeChat.Application.Conversations;

public interface IMessageService
{
    /// <summary>
    /// Sends a message. Repeating the call with the same client id returns the message that was
    /// already sent, so devices can safely try again when they are not sure that it arrived.
    /// </summary>
    Task<Result<MessageResponse>> SendAsync(
        Guid senderId,
        Guid conversationId,
        Guid clientId,
        SendMessageRequest request,
        CancellationToken cancellationToken);

    /// <summary>Reads the history backwards, from the newest message to the oldest.</summary>
    Task<Result<CursorPage<MessageResponse>>> ListAsync(
        Guid userId,
        Guid conversationId,
        ListMessagesRequest request,
        CancellationToken cancellationToken);
}
