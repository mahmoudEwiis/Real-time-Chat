using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using RealTimeChat.Api.Authentication;
using RealTimeChat.Application.Authentication;
using RealTimeChat.Application.Conversations;
using RealTimeChat.Application.Presence;

namespace RealTimeChat.Api.RealTime;

/// <summary>The events that clients receive.</summary>
public interface IChatClient
{
    Task MessageSent(MessageResponse message);

    Task MessageEdited(MessageResponse message);

    Task MessageDeleted(MessageResponse message);

    Task ReactionsChanged(MessageResponse message);

    Task ConversationAdded(ConversationAddedEvent added);

    Task ConversationRemoved(ConversationRemovedEvent removed);

    Task ConversationChanged(ConversationChangedEvent change);

    Task ReceiptChanged(ReceiptChangedEvent change);

    Task PresenceChanged(PresenceChangedEvent change);

    Task Typing(TypingEvent typing);
}

/// <summary>
/// The live connection of a device. Changes are made through the API, and announced here. Only what
/// is not worth storing is sent over the connection itself.
/// </summary>
[Authorize]
public sealed class ChatHub(
    IPresenceTracker presence,
    ITypingService typing,
    ISessionService sessions,
    LiveSessions liveSessions,
    TimeProvider timeProvider) : Hub<IChatClient>
{
    public const string Path = "/hubs/chat";

    private static readonly TimeSpan MinTypingInterval = TimeSpan.FromSeconds(1);
    private static readonly object LastTypingKey = new();

    public override async Task OnConnectedAsync()
    {
        var userId = Context.User!.GetUserId();
        liveSessions.Add(Context);
        presence.Connect(userId);

        try
        {
            // The session may have ended after the token was checked, but before the connection was known here.
            if (!await sessions.IsActiveAsync(userId, Context.User!.GetSessionId(), Context.ConnectionAborted))
            {
                Context.Abort();
            }
        }
        catch
        {
            // SignalR does not call OnDisconnectedAsync after a failure in here.
            Forget();
            throw;
        }
    }

    public override Task OnDisconnectedAsync(Exception? exception)
    {
        Forget();
        return base.OnDisconnectedAsync(exception);
    }

    /// <summary>Clients call this every few seconds while their user is typing.</summary>
    public async Task Typing(Guid conversationId)
    {
        // Every call reaches other people's devices, so a client cannot flood them.
        var now = timeProvider.GetTimestamp();
        if (Context.Items.TryGetValue(LastTypingKey, out var last)
            && timeProvider.GetElapsedTime((long)last!, now) < MinTypingInterval)
        {
            return;
        }

        Context.Items[LastTypingKey] = now;
        await typing.AnnounceAsync(Context.User!.GetUserId(), conversationId, Context.ConnectionAborted);
    }

    private void Forget()
    {
        liveSessions.Remove(Context);
        presence.Disconnect(Context.User!.GetUserId());
    }
}
