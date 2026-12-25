using Microsoft.AspNetCore.SignalR;
using RealTimeChat.Application.Conversations;
using RealTimeChat.Application.Presence;

namespace RealTimeChat.Api.RealTime;

internal sealed class SignalRChatNotifier(IHubContext<ChatHub, IChatClient> hub) : IChatNotifier
{
    public Task MessageSentAsync(IReadOnlyCollection<Guid> memberIds, MessageResponse message) =>
        To(memberIds).MessageSent(message);

    public Task MessageEditedAsync(IReadOnlyCollection<Guid> memberIds, MessageResponse message) =>
        To(memberIds).MessageEdited(message);

    public Task MessageDeletedAsync(IReadOnlyCollection<Guid> memberIds, MessageResponse message) =>
        To(memberIds).MessageDeleted(message);

    public Task ReactionsChangedAsync(IReadOnlyCollection<Guid> memberIds, MessageResponse message) =>
        To(memberIds).ReactionsChanged(message);

    public Task ConversationAddedAsync(IReadOnlyCollection<Guid> userIds, ConversationAddedEvent added) =>
        To(userIds).ConversationAdded(added);

    public Task ConversationRemovedAsync(IReadOnlyCollection<Guid> userIds, ConversationRemovedEvent removed) =>
        To(userIds).ConversationRemoved(removed);

    public Task ConversationChangedAsync(IReadOnlyCollection<Guid> memberIds, ConversationChangedEvent change) =>
        To(memberIds).ConversationChanged(change);

    public Task ReceiptChangedAsync(IReadOnlyCollection<Guid> memberIds, ReceiptChangedEvent change) =>
        To(memberIds).ReceiptChanged(change);

    public Task PresenceChangedAsync(IReadOnlyCollection<Guid> userIds, PresenceChangedEvent change) =>
        To(userIds).PresenceChanged(change);

    public Task TypingAsync(IReadOnlyCollection<Guid> userIds, TypingEvent typing) =>
        To(userIds).Typing(typing);

    private IChatClient To(IReadOnlyCollection<Guid> userIds) =>
        hub.Clients.Users([.. userIds.Select(id => id.ToString())]);
}
