using System.Net;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using RealTimeChat.Infrastructure.Authentication;
using RealTimeChat.IntegrationTests.Auth;
using static RealTimeChat.IntegrationTests.Conversations.ChatRequests;

namespace RealTimeChat.IntegrationTests.RealTime;

public class ChatHubTests(DatabaseApiFactory factory)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Message_reaches_every_device_of_both_people()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        await using var saraPhone = await LiveConnection.OpenAsync(factory, sara);
        await using var omarPhone = await LiveConnection.OpenAsync(factory, omar);
        await using var omarLaptop = await LiveConnection.OpenAsync(factory, omar);

        var sent = await SendAsync(sara, conversation.Id, "أهلا 👋");

        Assert.Equivalent(sent, await saraPhone.NextMessageAsync(), strict: true);
        Assert.Equivalent(sent, await omarPhone.NextMessageAsync(), strict: true);
        Assert.Equivalent(sent, await omarLaptop.NextMessageAsync(), strict: true);
    }

    [Fact]
    public async Task Other_people_receive_nothing()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var mona = await SignedInClient.CreateAsync(factory);
        await using var live = await LiveConnection.OpenAsync(factory, mona);
        await SendAsync(sara, (await OpenAsync(sara, omar)).Id, "For Omar");

        // Events arrive in order, so this one would come second if the other had been delivered.
        var forMona = await SendAsync(sara, (await OpenAsync(sara, mona)).Id, "For Mona");

        Assert.Equivalent(forMona, await live.NextMessageAsync(), strict: true);
    }

    [Fact]
    public async Task Repeated_request_is_announced_once()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        await using var live = await LiveConnection.OpenAsync(factory, omar);
        var clientId = Guid.NewGuid();

        var first = await SendAsync(sara, conversation.Id, "Hello", clientId);
        await SendAsync(sara, conversation.Id, "Hello", clientId);
        var second = await SendAsync(sara, conversation.Id, "Next");

        Assert.Equivalent(first, await live.NextMessageAsync(), strict: true);
        Assert.Equivalent(second, await live.NextMessageAsync(), strict: true);
    }

    [Theory]
    [InlineData("/hubs/chat/negotiate?negotiateVersion=1")]
    [InlineData("/hubs/chat/negotiate?negotiateVersion=1&access_token=forged")]
    public async Task Connection_needs_a_valid_token(string url)
    {
        using var client = factory.CreateClient();

        using var response = await client.PostAsync(url, content: null, Token);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Token_in_the_address_only_works_for_the_connection()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var anonymous = factory.CreateClient();

        using var response = await anonymous.GetAsync(
            $"/api/users/me?access_token={sara.Http.DefaultRequestHeaders.Authorization!.Parameter}", Token);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Connection_closes_when_its_token_is_no_longer_accepted()
    {
        var options = factory.Services.GetRequiredService<IOptions<JwtOptions>>();
        // Expired tokens are accepted for 30 more seconds, and this one has used most of them.
        var expiresSoon = new OffsetTimeProvider(
            TimeSpan.FromSeconds(-27) - TimeSpan.FromMinutes(options.Value.AccessTokenMinutes));
        using var sara = await SignedInClient.CreateAsync(factory);
        var token = new JwtAccessTokenIssuer(options, expiresSoon).Issue(sara.UserId, sara.SessionId, "sara", []);

        await using var live = await LiveConnection.OpenAsync(factory, token.Value);

        await live.WaitUntilClosedAsync();
        using var client = factory.CreateClient();
        using var response = await client.PostAsync(
            $"/hubs/chat/negotiate?negotiateVersion=1&access_token={token.Value}", content: null, Token);
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Connections_close_when_their_session_ends()
    {
        using var laptop = await SignedInClient.CreateAsync(factory);
        using var phone = await SignedInClient.CreateAsync(factory, laptop.User);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(laptop, omar);
        await using var laptopLive = await LiveConnection.OpenAsync(factory, laptop);
        await using var phoneLive = await LiveConnection.OpenAsync(factory, phone);

        using var response = await laptop.Http.DeleteAsync("/api/sessions/others", Token);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        await phoneLive.WaitUntilClosedAsync();
        var sent = await SendAsync(omar, conversation.Id, "Still there?");
        Assert.Equivalent(sent, await laptopLive.NextMessageAsync(), strict: true);
    }

    private sealed class OffsetTimeProvider(TimeSpan offset) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => base.GetUtcNow() + offset;
    }
}
