using System.Threading.Channels;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.SignalR.Client;
using RealTimeChat.Application.Conversations;
using RealTimeChat.Application.Presence;
using RealTimeChat.IntegrationTests.Auth;

namespace RealTimeChat.IntegrationTests.RealTime;

/// <summary>Connects like a browser does: over a WebSocket, with the access token in the address.</summary>
internal sealed class LiveConnection : IAsyncDisposable
{
    private static readonly TimeSpan Timeout = TimeSpan.FromSeconds(10);

    private readonly HubConnection _connection;
    private readonly Channel<MessageResponse> _messages = Channel.CreateUnbounded<MessageResponse>();
    private readonly Channel<MessageResponse> _edits = Channel.CreateUnbounded<MessageResponse>();
    private readonly Channel<MessageResponse> _deletions = Channel.CreateUnbounded<MessageResponse>();
    private readonly Channel<MessageResponse> _reactions = Channel.CreateUnbounded<MessageResponse>();
    private readonly Channel<PresenceChangedEvent> _presence = Channel.CreateUnbounded<PresenceChangedEvent>();
    private readonly Channel<ConversationAddedEvent> _added = Channel.CreateUnbounded<ConversationAddedEvent>();
    private readonly Channel<ConversationRemovedEvent> _removed =
        Channel.CreateUnbounded<ConversationRemovedEvent>();
    private readonly Channel<ConversationChangedEvent> _changes =
        Channel.CreateUnbounded<ConversationChangedEvent>();
    private readonly Channel<ReceiptChangedEvent> _receipts = Channel.CreateUnbounded<ReceiptChangedEvent>();
    private readonly Channel<TypingEvent> _typing = Channel.CreateUnbounded<TypingEvent>();
    private readonly TaskCompletionSource _closed = new(TaskCreationOptions.RunContinuationsAsynchronously);

    private LiveConnection(HubConnection connection)
    {
        _connection = connection;
        connection.On<MessageResponse>("MessageSent", message => _messages.Writer.TryWrite(message));
        connection.On<MessageResponse>("MessageEdited", message => _edits.Writer.TryWrite(message));
        connection.On<MessageResponse>("MessageDeleted", message => _deletions.Writer.TryWrite(message));
        connection.On<MessageResponse>("ReactionsChanged", message => _reactions.Writer.TryWrite(message));
        connection.On<PresenceChangedEvent>("PresenceChanged", change => _presence.Writer.TryWrite(change));
        connection.On<ConversationAddedEvent>("ConversationAdded", added => _added.Writer.TryWrite(added));
        connection.On<ConversationRemovedEvent>("ConversationRemoved", removed => _removed.Writer.TryWrite(removed));
        connection.On<ConversationChangedEvent>("ConversationChanged", change => _changes.Writer.TryWrite(change));
        connection.On<ReceiptChangedEvent>("ReceiptChanged", change => _receipts.Writer.TryWrite(change));
        connection.On<TypingEvent>("Typing", typing => _typing.Writer.TryWrite(typing));
        connection.Closed += _ =>
        {
            _closed.TrySetResult();
            return Task.CompletedTask;
        };
    }

    public static Task<LiveConnection> OpenAsync(WebApplicationFactory<Program> factory, SignedInClient client) =>
        OpenAsync(factory, client.Http.DefaultRequestHeaders.Authorization!.Parameter!);

    public static async Task<LiveConnection> OpenAsync(WebApplicationFactory<Program> factory, string token)
    {
        var connection = new HubConnectionBuilder()
            .WithUrl($"https://localhost/hubs/chat?access_token={token}", options =>
            {
                options.Transports = HttpTransportType.WebSockets;
                options.SkipNegotiation = true;
                options.WebSocketFactory = async (context, cancellationToken) =>
                    await factory.Server.CreateWebSocketClient().ConnectAsync(context.Uri, cancellationToken);
            })
            .Build();
        var live = new LiveConnection(connection);
        await connection.StartAsync(TestContext.Current.CancellationToken);
        return live;
    }

    public Task<MessageResponse> NextMessageAsync() =>
        _messages.Reader.ReadAsync(TestContext.Current.CancellationToken).AsTask().WaitAsync(Timeout);

    public Task<MessageResponse> NextEditAsync() =>
        _edits.Reader.ReadAsync(TestContext.Current.CancellationToken).AsTask().WaitAsync(Timeout);

    public Task<MessageResponse> NextDeletionAsync() =>
        _deletions.Reader.ReadAsync(TestContext.Current.CancellationToken).AsTask().WaitAsync(Timeout);

    public Task<MessageResponse> NextReactionAsync() =>
        _reactions.Reader.ReadAsync(TestContext.Current.CancellationToken).AsTask().WaitAsync(Timeout);

    public Task<PresenceChangedEvent> NextPresenceAsync() =>
        _presence.Reader.ReadAsync(TestContext.Current.CancellationToken).AsTask().WaitAsync(Timeout);

    public Task<ConversationAddedEvent> NextAddedAsync() =>
        _added.Reader.ReadAsync(TestContext.Current.CancellationToken).AsTask().WaitAsync(Timeout);

    public Task<ConversationRemovedEvent> NextRemovedAsync() =>
        _removed.Reader.ReadAsync(TestContext.Current.CancellationToken).AsTask().WaitAsync(Timeout);

    public Task<ConversationChangedEvent> NextChangeAsync() =>
        _changes.Reader.ReadAsync(TestContext.Current.CancellationToken).AsTask().WaitAsync(Timeout);

    public Task<ReceiptChangedEvent> NextReceiptAsync() =>
        _receipts.Reader.ReadAsync(TestContext.Current.CancellationToken).AsTask().WaitAsync(Timeout);

    /// <summary>Everything received so far. Events are delivered in order.</summary>
    public IReadOnlyList<TypingEvent> ReadTyping()
    {
        List<TypingEvent> events = [];
        while (_typing.Reader.TryRead(out var typing))
        {
            events.Add(typing);
        }

        return events;
    }

    public Task SendTypingAsync(Guid conversationId) =>
        _connection.InvokeAsync("Typing", conversationId, TestContext.Current.CancellationToken);

    public Task SendAsync(string method, object argument) =>
        _connection.InvokeAsync(method, argument, TestContext.Current.CancellationToken);

    public Task WaitUntilClosedAsync() => _closed.Task.WaitAsync(Timeout);

    public ValueTask DisposeAsync() => _connection.DisposeAsync();
}
