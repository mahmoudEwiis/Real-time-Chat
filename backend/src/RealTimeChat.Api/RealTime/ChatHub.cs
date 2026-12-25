using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using RealTimeChat.Api.Authentication;
using RealTimeChat.Application.Conversations;
using RealTimeChat.Application.Presence;

namespace RealTimeChat.Api.RealTime;

/// <summary>The events that clients receive.</summary>
public interface IChatClient
{
    Task MessageSent(MessageResponse message);

    Task PresenceChanged(PresenceChangedEvent change);
}

/// <summary>The live connection of a device. Changes are made through the API, and announced here.</summary>
[Authorize]
public sealed class ChatHub(IPresenceTracker presence) : Hub<IChatClient>
{
    public const string Path = "/hubs/chat";

    public override Task OnConnectedAsync()
    {
        presence.Connect(Context.User!.GetUserId());
        return base.OnConnectedAsync();
    }

    public override Task OnDisconnectedAsync(Exception? exception)
    {
        presence.Disconnect(Context.User!.GetUserId());
        return base.OnDisconnectedAsync(exception);
    }
}
