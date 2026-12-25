using RealTimeChat.Domain.Common;

namespace RealTimeChat.Domain.Conversations;

/// <summary>A place where its members exchange messages.</summary>
public sealed class Conversation : Entity
{
    public const int GroupNameMaxLength = 100;
    public const int GroupMaxMembers = 100;

    private readonly List<ConversationMember> _members = [];

    private Conversation()
    {
    }

    /// <summary>
    /// Identifies the two people of a direct conversation, so that they can only have one together.
    /// Null for a group.
    /// </summary>
    public string? DirectKey { get; private set; }

    /// <summary>The name of a group. A direct conversation has none.</summary>
    public string? Name { get; private set; }

    public DateTimeOffset CreatedAt { get; private set; }

    /// <summary>The number of the newest message, or 0 when there is none.</summary>
    public long LastMessageNumber { get; private set; }

    /// <summary>The number of the latest change to a message, or 0 when none has changed.</summary>
    public long LastChangeNumber { get; private set; }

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
        conversation.Add(userId, MemberRole.Member, now);
        conversation.Add(otherUserId, MemberRole.Member, now);

        return conversation;
    }

    /// <summary>The caller checks the length of the name.</summary>
    public static Conversation StartGroup(
        string name,
        Guid ownerId,
        IReadOnlyCollection<Guid> otherUserIds,
        DateTimeOffset now)
    {
        if (otherUserIds.Count >= GroupMaxMembers)
        {
            throw new ArgumentException($"A group has up to {GroupMaxMembers} members.", nameof(otherUserIds));
        }

        var conversation = new Conversation
        {
            Name = name,
            CreatedAt = now,
            LastActivityAt = now,
        };
        conversation.Add(ownerId, MemberRole.Owner, now);
        foreach (var userId in otherUserIds)
        {
            conversation.Add(userId, MemberRole.Member, now);
        }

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
    public Message Post(
        Guid senderId,
        Guid clientId,
        string body,
        DateTimeOffset now,
        Message? replyTo = null,
        IReadOnlyCollection<Attachment>? attachments = null)
    {
        var message = Message.Create(
            Id, LastMessageNumber + 1, senderId, clientId, body, replyTo, attachments ?? [], now);
        LastMessageNumber = message.Number;
        LastActivityAt = now;

        return message;
    }

    /// <summary>
    /// Replaces the text of a message. The caller checks who may do this, and makes sure that
    /// simultaneous changes wait, like for <see cref="Post"/>.
    /// </summary>
    public void Edit(Message message, string body, DateTimeOffset now)
    {
        CheckContains(message);
        message.Edit(body, LastChangeNumber + 1, now);
        LastChangeNumber = message.ChangeNumber;
    }

    /// <summary>
    /// Removes the text of a message for everybody. The same rules apply as for <see cref="Edit"/>,
    /// but the message needs its reactions and attachments, because they are removed too.
    /// </summary>
    public void Delete(Message message, DateTimeOffset now)
    {
        CheckContains(message);
        message.Delete(LastChangeNumber + 1, now);
        LastChangeNumber = message.ChangeNumber;
    }

    /// <summary>
    /// Sets the reaction of a person to a message, or removes it when the emoji is null. The same
    /// rules apply as for <see cref="Edit"/>, but the message needs its reactions.
    /// </summary>
    public void React(Message message, Guid userId, string? emoji, DateTimeOffset now)
    {
        CheckContains(message);
        message.React(userId, emoji, LastChangeNumber + 1, now);
        LastChangeNumber = message.ChangeNumber;
    }

    /// <summary>
    /// Creates a message that tells the members about a change to the group. Call it after the
    /// change, and make sure that simultaneous messages wait, like for <see cref="Post"/>.
    /// </summary>
    public Message Announce(
        MessageKind kind,
        Guid actorId,
        IReadOnlyList<Guid> affectedUserIds,
        DateTimeOffset now)
    {
        if (Name is null || kind is MessageKind.Text)
        {
            throw new InvalidOperationException("Only changes to groups are announced.");
        }

        var body = kind is MessageKind.GroupCreated or MessageKind.GroupRenamed ? Name : string.Empty;
        var message = Message.CreateNotice(Id, LastMessageNumber + 1, kind, actorId, body, affectedUserIds, now);
        LastMessageNumber = message.Number;
        LastActivityAt = now;

        return message;
    }

    /// <summary>The caller checks the length of the name, and that the user may do this.</summary>
    public void Rename(string name)
    {
        if (Name is null)
        {
            throw new InvalidOperationException("A direct conversation has no name.");
        }

        Name = name;
    }

    /// <summary>The caller checks that they are not members yet, and that there is room.</summary>
    public void AddMembers(IReadOnlyCollection<Guid> userIds, bool shareHistory, DateTimeOffset now)
    {
        if (Name is null || _members.Count + userIds.Count > GroupMaxMembers)
        {
            throw new InvalidOperationException($"Only groups can grow, up to {GroupMaxMembers} members.");
        }

        foreach (var userId in userIds)
        {
            Add(userId, MemberRole.Member, now).SkipHistory(LastMessageNumber, shareHistory);
        }
    }

    /// <summary>The caller checks that the user may do this.</summary>
    public void RemoveMember(ConversationMember member)
    {
        if (member.Role is MemberRole.Owner)
        {
            throw new InvalidOperationException("A group always has an owner.");
        }

        _members.Remove(member);
    }

    private void CheckContains(Message message)
    {
        if (message.ConversationId != Id)
        {
            throw new ArgumentException("The message belongs to another conversation.", nameof(message));
        }
    }

    private ConversationMember Add(Guid userId, MemberRole role, DateTimeOffset now)
    {
        var member = new ConversationMember(Id, userId, role, now);
        _members.Add(member);
        return member;
    }
}
