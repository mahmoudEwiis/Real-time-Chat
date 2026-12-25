namespace RealTimeChat.Domain.Conversations;

/// <summary>What a person feels about a message. Everybody has up to one reaction to each message.</summary>
public sealed class MessageReaction
{
    public const int EmojiMaxLength = 16;

    /// <summary>The only reactions there are, so that nobody can put a text there.</summary>
    public static readonly IReadOnlyList<string> Emojis = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

    private MessageReaction()
    {
    }

    internal MessageReaction(Guid messageId, Guid userId, string emoji, DateTimeOffset now)
    {
        MessageId = messageId;
        UserId = userId;
        Change(emoji, now);
    }

    public Guid MessageId { get; private set; }

    public Guid UserId { get; private set; }

    public string Emoji { get; private set; } = null!;

    public DateTimeOffset ReactedAt { get; private set; }

    internal void Change(string emoji, DateTimeOffset now)
    {
        if (!Emojis.Contains(emoji))
        {
            throw new ArgumentException("This is not one of the reactions.", nameof(emoji));
        }

        Emoji = emoji;
        ReactedAt = now;
    }
}
