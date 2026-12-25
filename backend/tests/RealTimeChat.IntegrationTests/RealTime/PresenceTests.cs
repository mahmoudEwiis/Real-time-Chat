using RealTimeChat.Application.Presence;
using RealTimeChat.IntegrationTests.Auth;
using static RealTimeChat.IntegrationTests.Conversations.ChatRequests;

namespace RealTimeChat.IntegrationTests.RealTime;

public class PresenceTests(DatabaseApiFactory factory)
{
    [Fact]
    public async Task Partner_sees_when_somebody_comes_and_leaves()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var omarId = await GetIdAsync(omar);
        var conversation = await OpenAsync(sara, omar);
        await SendAsync(sara, conversation.Id, "Hello");
        Assert.Equal(new PresenceResponse(false, null), conversation.PartnerPresence);
        await using var live = await LiveConnection.OpenAsync(factory, sara);

        await using (await LiveConnection.OpenAsync(factory, omar))
        {
            var online = new PresenceResponse(true, null);
            Assert.Equal(new PresenceChangedEvent(omarId, online), await live.NextPresenceAsync());
            Assert.Equal(online, Assert.Single((await ListAsync(sara)).Items).PartnerPresence);
            Assert.Equal(online, (await OpenAsync(sara, omar)).PartnerPresence);
        }

        var left = await live.NextPresenceAsync();
        Assert.False(left.Presence.IsOnline);
        Assert.InRange(
            left.Presence.LastSeenAt!.Value, DateTimeOffset.UtcNow.AddSeconds(-30), DateTimeOffset.UtcNow);

        // PostgreSQL stores microseconds, which are less precise than the event.
        var stored = Assert.Single((await ListAsync(sara)).Items).PartnerPresence!;
        Assert.False(stored.IsOnline);
        Assert.Equal(left.Presence.LastSeenAt.Value, stored.LastSeenAt!.Value, TimeSpan.FromMilliseconds(1));
    }

    [Fact]
    public async Task People_without_a_conversation_are_not_told()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var stranger = await SignedInClient.CreateAsync(factory);
        await OpenAsync(sara, omar);
        await using var live = await LiveConnection.OpenAsync(factory, sara);

        await using var strangerDevice = await LiveConnection.OpenAsync(factory, stranger);
        await using var omarDevice = await LiveConnection.OpenAsync(factory, omar);

        // Changes are announced in order, so the stranger's would have come first.
        Assert.Equal(await GetIdAsync(omar), (await live.NextPresenceAsync()).UserId);
    }

    [Fact]
    public async Task Last_seen_is_stored_when_the_server_stops()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        await OpenAsync(sara, omar);
        DateTimeOffset stoppedAfter;

        await using (var secondServer = factory.WithWebHostBuilder(_ => { }))
        {
            var tracker = (IPresenceTracker)secondServer.Services.GetService(typeof(IPresenceTracker))!;
            tracker.Connect(await GetIdAsync(omar));
            // It is also stored on arrival, so make both times different.
            await Task.Delay(100, TestContext.Current.CancellationToken);
            stoppedAfter = DateTimeOffset.UtcNow;
        }

        Assert.True((await OpenAsync(sara, omar)).PartnerPresence!.LastSeenAt >= stoppedAfter);
    }
}
