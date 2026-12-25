using System.Net;
using System.Net.Http.Json;
using RealTimeChat.Application.Common;
using RealTimeChat.Application.Conversations;
using RealTimeChat.IntegrationTests.Auth;
using RealTimeChat.IntegrationTests.Support;
using static RealTimeChat.IntegrationTests.Conversations.ChatRequests;

namespace RealTimeChat.IntegrationTests.Conversations;

public class MissedMessagesTests(DatabaseApiFactory factory)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Device_catches_up_in_order_even_while_new_messages_arrive()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        var seen = await SendAsync(sara, conversation.Id, "Seen");
        await SendAsync(omar, conversation.Id, "Missed 1");
        await SendAsync(sara, conversation.Id, "Missed 2");
        await SendAsync(omar, conversation.Id, "Missed 3");

        var first = await ReadAsync(omar, conversation.Id, $"after={seen.Number}&limit=2");
        await SendAsync(sara, conversation.Id, "Meanwhile");
        var second = await ReadAsync(omar, conversation.Id, $"after={first.NextCursor}&limit=2");

        Assert.Equal(["Missed 1", "Missed 2"], first.Items.Select(message => message.Body));
        Assert.Equal(["Missed 3", "Meanwhile"], second.Items.Select(message => message.Body));
        Assert.Null(second.NextCursor);
    }

    [Fact]
    public async Task Up_to_date_device_receives_nothing()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        var last = await SendAsync(sara, conversation.Id, "Hello");

        var page = await ReadAsync(omar, conversation.Id, $"after={last.Number}");

        Assert.Empty(page.Items);
        Assert.Null(page.NextCursor);
    }

    [Fact]
    public async Task Device_without_messages_starts_at_the_first_one()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var mona = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        var sent = await SendAsync(sara, conversation.Id, "For Omar");
        await SendAsync(sara, (await OpenAsync(sara, mona)).Id, "For Mona");

        var page = await ReadAsync(omar, conversation.Id, "after=0");

        Assert.Equivalent(sent, Assert.Single(page.Items), strict: true);
    }

    [Fact]
    public async Task Only_members_can_catch_up()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var stranger = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        await SendAsync(sara, conversation.Id, "Secret");

        using var response = await stranger.Http.GetAsync($"{Url(conversation.Id)}?after=0", Token);

        await ProblemAssert.HasCodeAsync(response, HttpStatusCode.NotFound, "conversations.not_found");
    }

    [Theory]
    [InlineData("")]
    [InlineData("after=-1")]
    [InlineData("after=abc")]
    [InlineData("after=0&limit=0")]
    [InlineData("after=0&limit=101")]
    public async Task Invalid_request_is_rejected(string queryString)
    {
        using var sara = await SignedInClient.CreateAsync(factory);

        using var response = await sara.Http.GetAsync($"{Url(Guid.NewGuid())}?{queryString}", Token);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    private static string Url(Guid conversationId) => $"/api/conversations/{conversationId}/messages/missed";

    private static async Task<CursorPage<MessageResponse>> ReadAsync(
        SignedInClient client,
        Guid conversationId,
        string queryString) =>
        (await client.Http.GetFromJsonAsync<CursorPage<MessageResponse>>(
            $"{Url(conversationId)}?{queryString}", Token))!;
}
