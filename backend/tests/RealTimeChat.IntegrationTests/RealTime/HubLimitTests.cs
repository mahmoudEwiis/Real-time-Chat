using System.Net;
using RealTimeChat.IntegrationTests.Auth;
using RealTimeChat.IntegrationTests.Support;

namespace RealTimeChat.IntegrationTests.RealTime;

public class HubLimitTests(DatabaseApiFactory factory)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Each_user_has_a_limited_number_of_connections()
    {
        await using var host = factory.WithWebHostBuilder(
            builder => builder.UseSetting("RateLimiting:ConnectionsPerUser", "2"));
        using var sara = await SignedInClient.CreateAsync(host);
        using var omar = await SignedInClient.CreateAsync(host);
        await using var phone = await LiveConnection.OpenAsync(host, sara);
        var laptop = await LiveConnection.OpenAsync(host, sara);

        using (var refused = await NegotiateAsync(sara))
        using (var other = await NegotiateAsync(omar))
        {
            await ProblemAssert.HasCodeAsync(refused, HttpStatusCode.TooManyRequests, "rate_limited");
            Assert.Equal(HttpStatusCode.OK, other.StatusCode);
        }

        await laptop.DisposeAsync();

        // The server notices a moment later that the connection is closed.
        var deadline = DateTime.UtcNow.AddSeconds(10);
        HttpStatusCode status;
        do
        {
            await Task.Delay(50, Token);
            using var response = await NegotiateAsync(sara);
            status = response.StatusCode;
        }
        while (status != HttpStatusCode.OK && DateTime.UtcNow < deadline);

        Assert.Equal(HttpStatusCode.OK, status);
    }

    [Fact]
    public async Task Connection_closes_after_too_many_calls()
    {
        await using var host = factory.WithWebHostBuilder(
            builder => builder.UseSetting("RateLimiting:HubCallsPerMinute", "3"));
        using var sara = await SignedInClient.CreateAsync(host);
        using var omar = await SignedInClient.CreateAsync(host);
        await using var phone = await LiveConnection.OpenAsync(host, sara);
        await using var laptop = await LiveConnection.OpenAsync(host, sara);
        await using var other = await LiveConnection.OpenAsync(host, omar);

        // The limit counts all connections of the user together.
        await laptop.SendTypingAsync(Guid.NewGuid());
        await phone.SendTypingAsync(Guid.NewGuid());
        await phone.SendTypingAsync(Guid.NewGuid());
        await Assert.ThrowsAnyAsync<Exception>(() => phone.SendTypingAsync(Guid.NewGuid()));

        await phone.WaitUntilClosedAsync();
        await other.SendTypingAsync(Guid.NewGuid());
    }

    [Fact]
    public async Task Connection_closes_after_a_call_that_is_too_large()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        await using var live = await LiveConnection.OpenAsync(factory, sara);

        await Assert.ThrowsAnyAsync<Exception>(() => live.SendAsync("Typing", new string('a', 8 * 1024)));

        await live.WaitUntilClosedAsync();
    }

    private static Task<HttpResponseMessage> NegotiateAsync(SignedInClient client) =>
        client.Http.PostAsync("/hubs/chat/negotiate?negotiateVersion=1", content: null, Token);
}
