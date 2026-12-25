using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;
using RealTimeChat.Infrastructure.Presence;

namespace RealTimeChat.UnitTests.Presence;

public class PresenceTrackerTests
{
    private static readonly TimeSpan Delay = TimeSpan.FromSeconds(10);
    private static readonly Guid Sara = Guid.NewGuid();

    private readonly FakeTimeProvider _clock = new(new DateTimeOffset(2030, 1, 1, 12, 0, 0, TimeSpan.Zero));
    private readonly PresenceTracker _tracker;

    public PresenceTrackerTests() =>
        _tracker = new PresenceTracker(Options.Create(new PresenceOptions { OfflineDelay = Delay }), _clock);

    [Fact]
    public void User_is_online_until_the_delay_after_the_last_connection_has_passed()
    {
        var start = _clock.GetUtcNow();
        _tracker.Connect(Sara);
        _clock.Advance(TimeSpan.FromMinutes(5));
        _tracker.Disconnect(Sara);

        _clock.Advance(Delay - TimeSpan.FromMilliseconds(1));
        Assert.True(_tracker.IsOnline(Sara));

        _clock.Advance(TimeSpan.FromMilliseconds(1));
        Assert.False(_tracker.IsOnline(Sara));
        Assert.Equal(
            [new PresenceChange(Sara, true, start), new PresenceChange(Sara, false, start.AddMinutes(5))],
            ReadChanges());
    }

    [Fact]
    public void Short_interruptions_are_not_a_change()
    {
        _tracker.Connect(Sara);
        for (var i = 0; i < 3; i++)
        {
            _tracker.Disconnect(Sara);
            _clock.Advance(Delay / 2);
            _tracker.Connect(Sara);
            _clock.Advance(Delay * 2);
        }

        Assert.True(_tracker.IsOnline(Sara));
        Assert.Single(ReadChanges());
    }

    [Fact]
    public void User_stays_online_while_another_device_is_connected()
    {
        _tracker.Connect(Sara);
        _tracker.Connect(Sara);

        _tracker.Disconnect(Sara);
        _clock.Advance(Delay * 2);
        Assert.True(_tracker.IsOnline(Sara));

        _tracker.Disconnect(Sara);
        _clock.Advance(Delay);
        Assert.False(_tracker.IsOnline(Sara));
    }

    [Fact]
    public void Users_are_independent()
    {
        var omar = Guid.NewGuid();
        _tracker.Connect(Sara);
        _tracker.Connect(omar);

        _tracker.Disconnect(omar);
        _clock.Advance(Delay);

        Assert.Equal([Sara], _tracker.GetOnlineUsers());
    }

    private List<PresenceChange> ReadChanges()
    {
        List<PresenceChange> changes = [];
        while (_tracker.Changes.TryRead(out var change))
        {
            changes.Add(change);
        }

        return changes;
    }
}
