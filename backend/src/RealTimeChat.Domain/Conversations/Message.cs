using RealTimeChat.Domain.Common;

namespace RealTimeChat.Domain.Conversations;

public sealed class Message : Entity
{
    public const int BodyMaxLength = 4000;
    public const int MaxAttachments = 10;

    private readonly List<Attachment> _attachments = [];
    private readonly List<MessageReaction> _reactions = [];

    private Message()
    {
    }

    public Guid ConversationId { get; private set; }

    /// <summary>
    /// The position in the conversation: 1, 2, 3 and so on. It orders messages reliably, which clocks
    /// cannot do, and lets clients notice that they missed one.
    /// </summary>
    public long Number { get; private set; }

    public MessageKind Kind { get; private set; }

    /// <summary>Who wrote the text, or who changed the group.</summary>
    public Guid SenderId { get; private set; }

    /// <summary>Chosen by the sender's device, so that sending again after a lost response creates no duplicate.</summary>
    public Guid ClientId { get; private set; }

    /// <summary>The text, or the name of a group that was created or renamed. Empty for a deleted text and other notices.
    /// Attachments can be sent without a text.</summary>
    public string Body { get; private set; } = null!;

    /// <summary>The other people whom a change of the group was about.</summary>
    public IReadOnlyList<Guid> AffectedUserIds { get; private set; } = [];

    /// <summary>The message that this one answers. It is a text in the same conversation.</summary>
    public Guid? ReplyToId { get; private set; }

    public DateTimeOffset SentAt { get; private set; }

    /// <summary>When the text was last edited. Null if it is still the first one.</summary>
    public DateTimeOffset? EditedAt { get; private set; }

    /// <summary>
    /// When the sender deleted it. The message keeps its place, so that numbers have no gaps, but
    /// nothing of what it said.
    /// </summary>
    public DateTimeOffset? DeletedAt { get; private set; }

    /// <summary>
    /// The position of the last change among all changes to messages of the conversation. Devices use
    /// it to ask for what they missed. 0 if the message never changed.
    /// </summary>
    public long ChangeNumber { get; private set; }

    public IReadOnlyCollection<Attachment> Attachments => _attachments.AsReadOnly();

    public IReadOnlyCollection<MessageReaction> Reactions => _reactions.AsReadOnly();

    internal static Message Create(
        Guid conversationId,
        long number,
        Guid senderId,
        Guid clientId,
        string body,
        Message? replyTo,
        IReadOnlyCollection<Attachment> attachments,
        DateTimeOffset now)
    {
        if (body.Length > 0 || attachments.Count == 0)
        {
            CheckBody(body);
        }

        ArgumentOutOfRangeException.ThrowIfGreaterThan(attachments.Count, MaxAttachments, nameof(attachments));
        if (replyTo is not null
            && (replyTo.ConversationId != conversationId || replyTo is not { Kind: MessageKind.Text, DeletedAt: null }))
        {
            throw new ArgumentException("Only texts in the same conversation can be answered.", nameof(replyTo));
        }

        var message = new Message
        {
            ConversationId = conversationId,
            Number = number,
            SenderId = senderId,
            ClientId = clientId,
            Body = body,
            ReplyToId = replyTo?.Id,
            SentAt = now,
        };
        foreach (var attachment in attachments)
        {
            attachment.Send(message, message._attachments.Count);
            message._attachments.Add(attachment);
        }

        return message;
    }

    internal static Message CreateNotice(
        Guid conversationId,
        long number,
        MessageKind kind,
        Guid actorId,
        string body,
        IReadOnlyList<Guid> affectedUserIds,
        DateTimeOffset now) =>
        new()
        {
            ConversationId = conversationId,
            Number = number,
            Kind = kind,
            SenderId = actorId,
            ClientId = Guid.NewGuid(),
            Body = body,
            AffectedUserIds = affectedUserIds,
            SentAt = now,
        };

    internal void Edit(string body, long changeNumber, DateTimeOffset now)
    {
        CheckBody(body);
        CheckCanChange();

        Body = body;
        EditedAt = now;
        ChangeNumber = changeNumber;
    }

    internal void Delete(long changeNumber, DateTimeOffset now)
    {
        CheckCanChange();

        Body = string.Empty;
        ReplyToId = null;
        _attachments.Clear();
        _reactions.Clear();
        EditedAt = null;
        DeletedAt = now;
        ChangeNumber = changeNumber;
    }

    internal void React(Guid userId, string? emoji, long changeNumber, DateTimeOffset now)
    {
        CheckCanChange();

        var reaction = _reactions.SingleOrDefault(item => item.UserId == userId);
        if (emoji is null)
        {
            _reactions.RemoveAll(item => item.UserId == userId);
        }
        else if (reaction is null)
        {
            _reactions.Add(new MessageReaction(Id, userId, emoji, now));
        }
        else
        {
            reaction.Change(emoji, now);
        }

        ChangeNumber = changeNumber;
    }

    private void CheckCanChange()
    {
        if (Kind is not MessageKind.Text || DeletedAt is not null)
        {
            throw new InvalidOperationException("Only texts that still exist can be changed.");
        }
    }

    private static void CheckBody(string body)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(body);
        ArgumentOutOfRangeException.ThrowIfGreaterThan(body.Length, BodyMaxLength, nameof(body));
    }
}
