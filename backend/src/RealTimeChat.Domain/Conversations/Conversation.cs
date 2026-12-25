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

    public IReadOnlyCollection<ConversationMember> Members => _members.AsReadOnly();

    public static Conversation StartDirect(Guid userId, Guid otherUserId, DateTimeOffset now)
    {
        var conversation = new Conversation
        {
            DirectKey = CreateDirectKey(userId, otherUserId),
            CreatedAt = now,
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

    private void Add(Guid userId, DateTimeOffset now) => _members.Add(new ConversationMember(Id, userId, now));
}
