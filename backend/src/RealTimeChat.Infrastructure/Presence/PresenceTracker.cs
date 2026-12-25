using System.Threading.Channels;
using Microsoft.Extensions.Options;
using RealTimeChat.Application.Presence;

namespace RealTimeChat.Infrastructure.Presence;

/// <param name="UserId">The user who came or left.</param>
/// <param name="IsOnline">Whether they are online now.</param>
/// <param name="At">When they connected, or when their last connection closed.</param>
public sealed record PresenceChange(Guid UserId, bool IsOnline, DateTimeOffset At);

/// <summary>
/// Counts connections in memory, which is enough as long as the API runs as a single instance.
/// </summary>
public sealed class PresenceTracker(IOptions<PresenceOptions> options, TimeProvider timeProvider) : IPresenceTracker
{
    private readonly Lock _lock = new();
    private readonly Dictionary<Guid, OnlineUser> _online = [];
    private readonly Channel<PresenceChange> _changes = Channel.CreateUnbounded<PresenceChange>();

    /// <summary>Every change, in the order in which they happened.</summary>
    public ChannelReader<PresenceChange> Changes => _changes.Reader;

    public void Connect(Guid userId)
    {
        lock (_lock)
        {
            if (_online.TryGetValue(userId, out var user))
            {
                user.Connections++;
                user.Leaving?.Dispose();
                user.Leaving = null;
                return;
            }

            _online.Add(userId, new OnlineUser { Connections = 1 });
            _changes.Writer.TryWrite(new PresenceChange(userId, IsOnline: true, timeProvider.GetUtcNow()));
        }
    }

    public void Disconnect(Guid userId)
    {
        lock (_lock)
        {
            if (!_online.TryGetValue(userId, out var user) || --user.Connections > 0)
            {
                return;
            }

            var leaving = new Departure(userId, timeProvider.GetUtcNow());
            user.Leaving = leaving;
            leaving.Timer = timeProvider.CreateTimer(
                _ => Leave(leaving), state: null, options.Value.OfflineDelay, Timeout.InfiniteTimeSpan);
        }
    }

    public bool IsOnline(Guid userId)
    {
        lock (_lock)
        {
            return _online.ContainsKey(userId);
        }
    }

    public IReadOnlyCollection<Guid> GetOnlineUsers()
    {
        lock (_lock)
        {
            return [.. _online.Keys];
        }
    }

    private void Leave(Departure departure)
    {
        lock (_lock)
        {
            // The timer can fire at the moment when the user connects again.
            if (!_online.TryGetValue(departure.UserId, out var user) || user.Leaving != departure)
            {
                return;
            }

            departure.Dispose();
            _online.Remove(departure.UserId);
            _changes.Writer.TryWrite(new PresenceChange(departure.UserId, IsOnline: false, departure.At));
        }
    }

    private sealed class OnlineUser
    {
        public int Connections { get; set; }

        /// <summary>Set while there are no connections and the user still counts as online.</summary>
        public Departure? Leaving { get; set; }
    }

    private sealed class Departure(Guid userId, DateTimeOffset at) : IDisposable
    {
        public Guid UserId => userId;

        public DateTimeOffset At => at;

        public ITimer? Timer { get; set; }

        public void Dispose() => Timer?.Dispose();
    }
}
