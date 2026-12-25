using Microsoft.AspNetCore.SignalR;
using RealTimeChat.Application.Conversations;
using RealTimeChat.Application.Presence;

namespace RealTimeChat.Api.RealTime;

internal sealed class SignalRChatNotifier(IHubContext<ChatHub, IChatClient> hub) : IChatNotifier
{
    public Task MessageSentAsync(IReadOnlyCollection<Guid> memberIds, MessageResponse message) =>
        To(memberIds).MessageSent(message);

    public Task PresenceChangedAsync(IReadOnlyCollection<Guid> userIds, PresenceChangedEvent change) =>
        To(userIds).PresenceChanged(change);

    private IChatClient To(IReadOnlyCollection<Guid> userIds) =>
        hub.Clients.Users([.. userIds.Select(id => id.ToString())]);
}
