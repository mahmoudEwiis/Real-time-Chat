using Microsoft.AspNetCore.SignalR;
using RealTimeChat.Application.Conversations;

namespace RealTimeChat.Api.RealTime;

internal sealed class SignalRChatNotifier(IHubContext<ChatHub, IChatClient> hub) : IChatNotifier
{
    public Task MessageSentAsync(IReadOnlyCollection<Guid> memberIds, MessageResponse message) =>
        hub.Clients.Users([.. memberIds.Select(id => id.ToString())]).MessageSent(message);
}
