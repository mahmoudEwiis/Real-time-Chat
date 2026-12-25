using RealTimeChat.Application.Presence;

namespace RealTimeChat.Application.Conversations;

/// <summary>
/// Tells connected devices what happened. Devices that are offline miss it, so everything
/// that matters later can also be read from the API.
/// </summary>
public interface IChatNotifier
{
    /// <summary>Goes to every device of the members, including the sender's other ones.</summary>
    Task MessageSentAsync(IReadOnlyCollection<Guid> memberIds, MessageResponse message);

    /// <summary>Goes to every device of the members who can see the message.</summary>
    Task MessageEditedAsync(IReadOnlyCollection<Guid> memberIds, MessageResponse message);

    /// <summary>Goes to every device of the members who could see the message.</summary>
    Task MessageDeletedAsync(IReadOnlyCollection<Guid> memberIds, MessageResponse message);

    /// <summary>Goes to every device of the members who can see the message.</summary>
    Task ReactionsChangedAsync(IReadOnlyCollection<Guid> memberIds, MessageResponse message);

    Task ConversationAddedAsync(IReadOnlyCollection<Guid> userIds, ConversationAddedEvent added);

    Task ConversationRemovedAsync(IReadOnlyCollection<Guid> userIds, ConversationRemovedEvent removed);

    Task ConversationChangedAsync(IReadOnlyCollection<Guid> memberIds, ConversationChangedEvent change);

    /// <summary>Goes to every device of the members, so the user's other ones know what was read.</summary>
    Task ReceiptChangedAsync(IReadOnlyCollection<Guid> memberIds, ReceiptChangedEvent change);

    Task PresenceChangedAsync(IReadOnlyCollection<Guid> userIds, PresenceChangedEvent change);

    Task TypingAsync(IReadOnlyCollection<Guid> userIds, TypingEvent typing);
}
