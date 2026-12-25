using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using RealTimeChat.Application.Conversations;

namespace RealTimeChat.Api.RealTime;

/// <summary>The events that clients receive.</summary>
public interface IChatClient
{
    Task MessageSent(MessageResponse message);
}

/// <summary>The live connection of a device. Changes are made through the API, and announced here.</summary>
[Authorize]
public sealed class ChatHub : Hub<IChatClient>
{
    public const string Path = "/hubs/chat";
}
