using System.Net;
using System.Net.Http.Json;
using RealTimeChat.Application.Common;
using RealTimeChat.Application.Conversations;
using RealTimeChat.IntegrationTests.Auth;
using RealTimeChat.IntegrationTests.Support;
using static RealTimeChat.IntegrationTests.Conversations.ChatRequests;

namespace RealTimeChat.IntegrationTests.Conversations;

public class MessageSearchTests(DatabaseApiFactory factory)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Finds_messages_in_all_conversations_and_tells_where_they_are()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var mona = await SignedInClient.CreateAsync(factory);
        var direct = await OpenAsync(sara, omar);
        var group = await CreateGroupAsync(mona, "Lunch", sara);
        var first = await SendAsync(omar, direct.Id, "Lunch at noon?");
        await SendAsync(sara, direct.Id, "Dinner is better");
        var second = await SendAsync(mona, group.Id, "Who brings LUNCH");

        var everywhere = await SearchAsync(sara, "lunch");
        var inDirect = await SearchAsync(sara, "lunch", $"&conversationId={direct.Id}");

        // The name of the group is not a text that somebody wrote.
        Assert.Equal([second.Id, first.Id], everywhere.Items.Select(item => item.Message.Id));
        Assert.Equal(("Lunch", null), (everywhere.Items[0].GroupName, everywhere.Items[0].Partner));
        Assert.Equal((null, omar.UserId), (everywhere.Items[1].GroupName, everywhere.Items[1].Partner!.Id));
        Assert.Equivalent(first, Assert.Single(inDirect.Items).Message, strict: true);
        Assert.Null(everywhere.NextCursor);
    }

    [Theory]
    [InlineData("احمد", "أَحْمَد وصل")]
    [InlineData("أحمد", "احمد وصل")]
    [InlineData("مدرسه", "المدرسة الجديدة")]
    [InlineData("علي", "على المكتب")]
    [InlineData("سلام", "ســـلام")]
    [InlineData("2026", "سنة ٢٠٢٦")]
    [InlineData("القاهرة رحلة", "رحلة إلى القاهرة")]
    [InlineData("CAFÉ", "le café")]
    [InlineData("100%", "It is 100% sure")]
    [InlineData("a_b", "see a_b here")]
    [InlineData("c:\\temp", "in C:\\Temp now")]
    public async Task Finds_different_ways_to_write_the_same(string query, string body)
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var sent = await SendAsync(omar, (await OpenAsync(sara, omar)).Id, body);

        Assert.Equal(sent.Id, Assert.Single((await SearchAsync(sara, query)).Items).Message.Id);
    }

    [Theory]
    [InlineData("a_b")]
    [InlineData("a%b")]
    [InlineData("hello goodbye")]
    public async Task Does_not_find_what_only_looks_similar(string query)
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        await SendAsync(omar, (await OpenAsync(sara, omar)).Id, "Hello axb");

        Assert.Empty((await SearchAsync(sara, query)).Items);
    }

    [Fact]
    public async Task Only_finds_what_the_user_can_see()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var mona = await SignedInClient.CreateAsync(factory);
        using var stranger = await SignedInClient.CreateAsync(factory);
        var group = await CreateGroupAsync(sara, "Friends", omar);
        await SendAsync(sara, group.Id, "Secret plan");
        using var added = await sara.Http.PostAsJsonAsync(
            $"/api/groups/{group.Id}/members", new AddMembersRequest([mona.UserId], ShareHistory: false), Token);
        added.EnsureSuccessStatusCode();
        var later = await SendAsync(omar, group.Id, "The plan changed");

        Assert.Equal(later.Id, Assert.Single((await SearchAsync(mona, "plan")).Items).Message.Id);
        Assert.Empty((await SearchAsync(stranger, "plan")).Items);
        using var response = await stranger.Http.GetAsync(
            $"/api/messages?query=plan&conversationId={group.Id}", Token);
        await ProblemAssert.HasCodeAsync(response, HttpStatusCode.NotFound, "conversations.not_found");

        using var left = await omar.Http.PostAsync($"/api/groups/{group.Id}/leave", content: null, Token);
        left.EnsureSuccessStatusCode();
        Assert.Empty((await SearchAsync(omar, "plan")).Items);
    }

    [Fact]
    public async Task Follows_edits_and_deletions()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        var sent = await SendAsync(sara, conversation.Id, "Tuesday");
        var url = $"/api/conversations/{conversation.Id}/messages/{sent.Id}";

        using var edited = await sara.Http.PutAsJsonAsync($"{url}/body", new EditMessageRequest("Friday"), Token);
        edited.EnsureSuccessStatusCode();
        Assert.Empty((await SearchAsync(omar, "tuesday")).Items);
        Assert.Single((await SearchAsync(omar, "friday")).Items);

        using var deleted = await sara.Http.DeleteAsync(url, Token);
        deleted.EnsureSuccessStatusCode();
        Assert.Empty((await SearchAsync(omar, "friday")).Items);
    }

    [Fact]
    public async Task Pages_go_back_to_the_oldest_match()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var mona = await SignedInClient.CreateAsync(factory);
        Guid[] conversations = [(await OpenAsync(sara, omar)).Id, (await OpenAsync(sara, mona)).Id];
        var expected = new List<Guid>();
        for (var number = 0; number < 5; number++)
        {
            expected.Insert(0, (await SendAsync(sara, conversations[number % 2], $"Match {number}")).Id);
        }

        var found = new List<Guid>();
        string? cursor = null;
        do
        {
            var page = await SearchAsync(sara, "match", $"&limit=2&cursor={cursor}");
            Assert.InRange(page.Items.Count, 1, 2);
            found.AddRange(page.Items.Select(item => item.Message.Id));
            cursor = page.NextCursor;
        }
        while (cursor is not null);

        Assert.Equal(expected, found);
    }

    [Theory]
    [InlineData("")]
    [InlineData("query=a")]
    [InlineData("query=%20%20a%20")]
    [InlineData("query=ًٌٍـــ")]
    [InlineData("query=hello&limit=51")]
    [InlineData("query=hello&cursor=x")]
    public async Task Invalid_search_is_rejected(string queryString)
    {
        using var client = await SignedInClient.CreateAsync(factory);

        using var response = await client.Http.GetAsync($"/api/messages?{queryString}", Token);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    private static async Task<CursorPage<FoundMessageResponse>> SearchAsync(
        SignedInClient client,
        string query,
        string more = "") =>
        (await client.Http.GetFromJsonAsync<CursorPage<FoundMessageResponse>>(
            $"/api/messages?query={Uri.EscapeDataString(query)}{more}", Token))!;
}
