using RealTimeChat.Domain.Common;

namespace RealTimeChat.Application.Conversations;

public interface IReceiptService
{
    /// <summary>
    /// Stores how far the user has received and read a conversation, and tells the members when
    /// something changed. Older numbers are ignored, so requests may arrive late or twice.
    /// </summary>
    Task<Result<ReceiptResponse>> AcknowledgeAsync(
        Guid userId,
        Guid conversationId,
        AcknowledgeRequest request,
        CancellationToken cancellationToken);
}

/// <param name="DeliveredNumber">Every message up to this number has reached one of the user's devices.</param>
/// <param name="ReadNumber">Every message up to this number has been read.</param>
public sealed record ReceiptResponse(long DeliveredNumber, long ReadNumber);

/// <summary>Events can overtake each other, so receivers keep the highest numbers.</summary>
/// <param name="ConversationId">Where the messages are.</param>
/// <param name="UserId">Who received or read them.</param>
/// <param name="Receipt">How far they are now.</param>
public sealed record ReceiptChangedEvent(Guid ConversationId, Guid UserId, ReceiptResponse Receipt);
