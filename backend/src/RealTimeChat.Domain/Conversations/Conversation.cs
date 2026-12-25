using RealTimeChat.Domain.Common;

namespace RealTimeChat.Domain.Conversations;

/// <summary>A place where its members exchange messages.</summary>
public sealed class Conversation : Entity
{
    private readonly List<ConversationMember> _members = [];

    private Conversation()
    {
    }

    /// <summary>Identifies the two people of a direct conversation, so that they can only have one together.</summary>
    public string DirectKey { get; private set; } = null!;

    public DateTimeOffset CreatedAt { get; private set; }

    /// <summary>The number of the newest message, or 0 when there is none.</summary>
    public long LastMessageNumber { get; private set; }

    /// <summary>When the newest message was sent, or when the conversation started.</summary>
    public DateTimeOffset LastActivityAt { get; private set; }

    public IReadOnlyCollection<ConversationMember> Members => _members.AsReadOnly();

    public static Conversation StartDirect(Guid userId, Guid otherUserId, DateTimeOffset now)
    {
        var conversation = new Conversation
        {
            DirectKey = CreateDirectKey(userId, otherUserId),
            CreatedAt = now,
            LastActivityAt = now,
        };
        conversation.Add(userId, now);
        conversation.Add(otherUserId, now);

        return conversation;
    }

    /// <summary>Returns the same key for the same two people, whoever comes first.</summary>
    public static string CreateDirectKey(Guid userId, Guid otherUserId)
    {
        if (userId == otherUserId)
        {
            throw new ArgumentException("A direct conversation needs two different people.", nameof(otherUserId));
        }

        return userId.CompareTo(otherUserId) < 0
            ? $"{userId:N}:{otherUserId:N}"
            : $"{otherUserId:N}:{userId:N}";
    }

    /// <summary>
    /// Creates the next message. The caller checks that the sender is a member, and makes sure that
    /// simultaneous messages are saved one after the other, because each one needs its own number.
    /// </summary>
    public Message Post(Guid senderId, Guid clientId, string body, DateTimeOffset now)
    {
        var message = Message.Create(Id, LastMessageNumber + 1, senderId, clientId, body, now);
        LastMessageNumber = message.Number;
        LastActivityAt = now;

        return message;
    }

    private void Add(Guid userId, DateTimeOffset now) => _members.Add(new ConversationMember(Id, userId, now));
}
