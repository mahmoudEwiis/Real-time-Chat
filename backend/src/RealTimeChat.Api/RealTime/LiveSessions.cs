using System.Collections.Concurrent;
using Microsoft.AspNetCore.SignalR;
using RealTimeChat.Api.Authentication;
using RealTimeChat.Application.Authentication;

namespace RealTimeChat.Api.RealTime;

/// <summary>Remembers which session opened each connection to this server.</summary>
public sealed class LiveSessions : ILiveSessions
{
    private readonly ConcurrentDictionary<string, HubCallerContext> _connections = new();

    public void Add(HubCallerContext connection) => _connections[connection.ConnectionId] = connection;

    public void Remove(HubCallerContext connection) => _connections.TryRemove(connection.ConnectionId, out _);

    public void Close(IReadOnlyCollection<Guid> sessionIds)
    {
        foreach (var (_, connection) in _connections)
        {
            if (sessionIds.Contains(connection.User!.GetSessionId()))
            {
                connection.Abort();
            }
        }
    }
}
