using System.Net;
using System.Net.Http.Json;
using RealTimeChat.Application.Common;
using RealTimeChat.Application.Conversations;
using RealTimeChat.IntegrationTests.Auth;
using RealTimeChat.IntegrationTests.Support;
using static RealTimeChat.IntegrationTests.Conversations.ChatRequests;

namespace RealTimeChat.IntegrationTests.Conversations;

public class MessageHistoryTests(DatabaseApiFactory factory)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Pages_go_back_to_the_first_message_even_while_new_ones_arrive()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        for (var number = 1; number <= 5; number++)
        {
            await SendAsync(number % 2 == 0 ? omar : sara, conversation.Id, $"Message {number}");
        }

        var first = await ReadAsync(omar, conversation.Id, "limit=2");
        await SendAsync(sara, conversation.Id, "Newer");
        var second = await ReadAsync(omar, conversation.Id, $"limit=2&cursor={first.NextCursor}");
        var third = await ReadAsync(omar, conversation.Id, $"limit=2&cursor={second.NextCursor}");

        Assert.Equal(["Message 5", "Message 4"], first.Items.Select(message => message.Body));
        Assert.Equal(["Message 3", "Message 2"], second.Items.Select(message => message.Body));
        Assert.Equal(["Message 1"], third.Items.Select(message => message.Body));
        Assert.Null(third.NextCursor);
    }

    [Fact]
    public async Task Full_last_page_has_no_cursor()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);

        Assert.Empty((await ReadAsync(sara, conversation.Id)).Items);

        var sent = await SendAsync(sara, conversation.Id, "Hello");
        var page = await ReadAsync(omar, conversation.Id, "limit=1");

        Assert.Equivalent(sent, Assert.Single(page.Items), strict: true);
        Assert.Null(page.NextCursor);
    }

    [Fact]
    public async Task History_only_contains_messages_of_the_conversation()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var mona = await SignedInClient.CreateAsync(factory);
        var withOmar = await OpenAsync(sara, omar);
        var withMona = await OpenAsync(sara, mona);
        await SendAsync(sara, withOmar.Id, "For Omar");
        await SendAsync(sara, withMona.Id, "For Mona");

        Assert.Equal("For Omar", Assert.Single((await ReadAsync(sara, withOmar.Id)).Items).Body);
    }

    [Fact]
    public async Task Only_members_can_read_the_history()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var stranger = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        await SendAsync(sara, conversation.Id, "Secret");

        using var response = await stranger.Http.GetAsync(Url(conversation.Id), Token);

        await ProblemAssert.HasCodeAsync(response, HttpStatusCode.NotFound, "conversations.not_found");
    }

    [Theory]
    [InlineData("cursor=0")]
    [InlineData("cursor=abc")]
    [InlineData("limit=0")]
    [InlineData("limit=101")]
    public async Task Invalid_request_is_rejected(string queryString)
    {
        using var sara = await SignedInClient.CreateAsync(factory);

        using var response = await sara.Http.GetAsync($"{Url(Guid.NewGuid())}?{queryString}", Token);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    private static string Url(Guid conversationId) => $"/api/conversations/{conversationId}/messages";

    private static async Task<CursorPage<MessageResponse>> ReadAsync(
        SignedInClient client,
        Guid conversationId,
        string queryString = "") =>
        (await client.Http.GetFromJsonAsync<CursorPage<MessageResponse>>(
            $"{Url(conversationId)}?{queryString}", Token))!;
}
