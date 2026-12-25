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

    /// <summary>
    /// Reads forwards from the last message that a device has. Numbers have no gaps, so after the
    /// last page it has everything. The cursor is the number to continue after.
    /// </summary>
    Task<Result<CursorPage<MessageResponse>>> ListMissedAsync(
        Guid userId,
        Guid conversationId,
        ListMissedMessagesRequest request,
        CancellationToken cancellationToken);

    /// <summary>Replaces the text of a message that the user has written.</summary>
    Task<Result<MessageResponse>> EditAsync(
        Guid userId,
        Guid conversationId,
        Guid messageId,
        EditMessageRequest request,
        CancellationToken cancellationToken);

    /// <summary>
    /// Deletes a message that the user has written, for everybody. An empty message stays in its
    /// place. Deleting it again changes nothing.
    /// </summary>
    Task<Result<MessageResponse>> DeleteAsync(
        Guid userId,
        Guid conversationId,
        Guid messageId,
        CancellationToken cancellationToken);

    /// <summary>Sets the user's reaction to a message, or removes it when the emoji is null.</summary>
    Task<Result<MessageResponse>> ReactAsync(
        Guid userId,
        Guid conversationId,
        Guid messageId,
        string? emoji,
        CancellationToken cancellationToken);

    /// <summary>
    /// Reads messages that changed after a device has loaded them, or that are quoted by one of
    /// those. The cursor is the number of the change to continue after.
    /// </summary>
    Task<Result<CursorPage<MessageResponse>>> ListChangesAsync(
        Guid userId,
        Guid conversationId,
        ListMessageChangesRequest request,
        CancellationToken cancellationToken);
}
