using RealTimeChat.Domain.Common;

namespace RealTimeChat.Domain.Conversations;

public sealed class Message : Entity
{
    public const int BodyMaxLength = 4000;

    private Message()
    {
    }

    public Guid ConversationId { get; private set; }

    /// <summary>
    /// The position in the conversation: 1, 2, 3 and so on. It orders messages reliably, which clocks
    /// cannot do, and lets clients notice that they missed one.
    /// </summary>
    public long Number { get; private set; }

    public Guid SenderId { get; private set; }

    /// <summary>Chosen by the sender's device, so that sending again after a lost response creates no duplicate.</summary>
    public Guid ClientId { get; private set; }

    public string Body { get; private set; } = null!;

    public DateTimeOffset SentAt { get; private set; }

    internal static Message Create(
        Guid conversationId,
        long number,
        Guid senderId,
        Guid clientId,
        string body,
        DateTimeOffset now)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(body);
        ArgumentOutOfRangeException.ThrowIfGreaterThan(body.Length, BodyMaxLength, nameof(body));

        return new Message
        {
            ConversationId = conversationId,
            Number = number,
            SenderId = senderId,
            ClientId = clientId,
            Body = body,
            SentAt = now,
        };
    }
}
