using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using RealTimeChat.Application.Common;
using RealTimeChat.Application.Conversations;
using RealTimeChat.Application.Users;
using RealTimeChat.Infrastructure.Persistence;
using RealTimeChat.IntegrationTests.Auth;
using RealTimeChat.IntegrationTests.Support;

namespace RealTimeChat.IntegrationTests.Conversations;

public class ConversationTests(DatabaseApiFactory factory)
{
    private static readonly DateTimeOffset Now = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Both_people_open_the_same_conversation_and_see_each_other()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);

        var bySara = await OpenAsync(sara, omar);
        var byOmar = await OpenAsync(omar, sara);

        Assert.Equal(bySara.Id, byOmar.Id);
        Assert.Equal(omar.User.UserName, bySara.Partner.UserName);
        Assert.Equal(sara.User.UserName, byOmar.Partner.UserName);
        Assert.Null(bySara.LastMessage);
    }

    [Fact]
    public async Task Simultaneous_requests_open_one_conversation()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var (saraId, omarId) = (await GetIdAsync(sara), await GetIdAsync(omar));

        var opened = await Task.WhenAll(Enumerable.Range(0, 8).Select(index =>
            index % 2 == 0 ? OpenAsync(sara, omarId) : OpenAsync(omar, saraId)));

        Assert.Single(opened.Select(conversation => conversation.Id).Distinct());
    }

    [Fact]
    public async Task Conversation_needs_another_existing_user()
    {
        using var sara = await SignedInClient.CreateAsync(factory);

        using var withSelf = await sara.Http.PutAsync(DirectUrl(await GetIdAsync(sara)), content: null, Token);
        using var withNobody = await sara.Http.PutAsync(DirectUrl(Guid.NewGuid()), content: null, Token);

        await ProblemAssert.HasCodeAsync(withSelf, HttpStatusCode.BadRequest, "conversations.with_self");
        await ProblemAssert.HasCodeAsync(withNobody, HttpStatusCode.NotFound, "users.not_found");
    }

    [Fact]
    public async Task Only_members_can_read_a_conversation()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var stranger = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        await PostAsync(conversation.Id, await GetIdAsync(sara), "Secret", Now);
        var url = $"/api/conversations/{conversation.Id}";

        using var response = await stranger.Http.GetAsync(url, Token);

        await ProblemAssert.HasCodeAsync(response, HttpStatusCode.NotFound, "conversations.not_found");
        Assert.Empty((await ListAsync(stranger)).Items);
        var read = await omar.Http.GetFromJsonAsync<ConversationResponse>(url, Token);
        Assert.Equal("Secret", read!.LastMessage!.Body);
    }

    [Fact]
    public async Task List_shows_the_newest_message_and_hides_empty_conversations()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var mona = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        await OpenAsync(mona, sara);
        await PostAsync(conversation.Id, await GetIdAsync(sara), "first", Now);
        await PostAsync(conversation.Id, await GetIdAsync(omar), "second", Now.AddMinutes(1));

        var page = await ListAsync(sara);

        var item = Assert.Single(page.Items);
        Assert.Equal(omar.User.UserName, item.Partner.UserName);
        Assert.Equal("second", item.LastMessage!.Body);
        Assert.Equal(2, item.LastMessage.Number);
        Assert.Equal(Now.AddMinutes(1), item.LastActivityAt);
        Assert.Null(page.NextCursor);
    }

    [Fact]
    public async Task Pages_list_every_conversation_once_from_newest_to_oldest()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        var saraId = await GetIdAsync(sara);
        var expected = new List<(DateTimeOffset At, Guid Id)>();

        // Several at the same moment, which the id has to put in order.
        foreach (var minute in new[] { 1, 3, 2, 2, 2 })
        {
            using var other = await SignedInClient.CreateAsync(factory);
            var conversation = await OpenAsync(sara, other);
            await PostAsync(conversation.Id, saraId, "Hello", Now.AddMinutes(minute));
            expected.Add((Now.AddMinutes(minute), conversation.Id));
        }

        var found = new List<ConversationResponse>();
        string? cursor = null;
        do
        {
            var page = await ListAsync(sara, cursor, limit: 2);
            Assert.InRange(page.Items.Count, 1, 2);
            found.AddRange(page.Items);
            cursor = page.NextCursor;
        }
        while (cursor is not null);

        Assert.Equal([3, 2, 2, 2, 1], found.Select(item => (item.LastActivityAt - Now).TotalMinutes));
        Assert.Equal(expected.Select(item => item.Id).Order(), found.Select(item => item.Id).Order());
    }

    [Theory]
    [InlineData("cursor=nonsense")]
    [InlineData("cursor=99999999999999999999_00000000000000000000000000000000")]
    [InlineData("cursor=9223372036854775807_00000000000000000000000000000000")]
    [InlineData("limit=0")]
    [InlineData("limit=51")]
    public async Task Invalid_list_request_is_rejected(string queryString)
    {
        using var sara = await SignedInClient.CreateAsync(factory);

        using var response = await sara.Http.GetAsync($"/api/conversations?{queryString}", Token);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    private static string DirectUrl(Guid userId) => $"/api/conversations/direct/{userId}";

    private static async Task<Guid> GetIdAsync(SignedInClient client) =>
        (await client.Http.GetFromJsonAsync<UserResponse>("/api/users/me", Token))!.Id;

    private static async Task<ConversationResponse> OpenAsync(SignedInClient client, SignedInClient other) =>
        await OpenAsync(client, await GetIdAsync(other));

    private static async Task<ConversationResponse> OpenAsync(SignedInClient client, Guid userId)
    {
        using var response = await client.Http.PutAsync(DirectUrl(userId), content: null, Token);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<ConversationResponse>(Token))!;
    }

    private static async Task<CursorPage<ConversationResponse>> ListAsync(
        SignedInClient client,
        string? cursor = null,
        int limit = 30)
    {
        var url = $"/api/conversations?limit={limit}" + (cursor is null ? "" : $"&cursor={cursor}");
        return (await client.Http.GetFromJsonAsync<CursorPage<ConversationResponse>>(url, Token))!;
    }

    private async Task PostAsync(Guid conversationId, Guid senderId, string body, DateTimeOffset now)
    {
        await using var scope = factory.Services.CreateAsyncScope();
        var database = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var conversation = await database.Conversations.SingleAsync(item => item.Id == conversationId, Token);
        database.Add(conversation.Post(senderId, Guid.NewGuid(), body, now));
        await database.SaveChangesAsync(Token);
    }
}
