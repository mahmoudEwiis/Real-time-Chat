using System.Net;
using System.Net.Http.Json;
using RealTimeChat.Application.Common;
using RealTimeChat.Application.Conversations;
using RealTimeChat.IntegrationTests.Auth;
using RealTimeChat.IntegrationTests.RealTime;
using RealTimeChat.IntegrationTests.Support;
using static RealTimeChat.IntegrationTests.Conversations.ChatRequests;

namespace RealTimeChat.IntegrationTests.Conversations;

public class ReactionTests(DatabaseApiFactory factory)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Reaction_reaches_everybody_and_can_change()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        var sent = await SendAsync(sara, conversation.Id, "Hello");
        await using var live = await LiveConnection.OpenAsync(factory, sara);

        var first = await ReactAsync(omar, sent, "👍");
        await ReactAsync(sara, sent, "😂");
        var last = await ReactAsync(omar, sent, "❤️");

        Assert.Empty(sent.Reactions);
        var omars = new ReactionResponse(omar.UserId, omar.User.DisplayName, "👍");
        Assert.Equivalent(sent with { Reactions = [omars], ChangeNumber = 1 }, first, strict: true);
        Assert.Equal(
            [new ReactionResponse(sara.UserId, sara.User.DisplayName, "😂"), omars with { Emoji = "❤️" }],
            last.Reactions);
        Assert.Equivalent(first, await live.NextReactionAsync(), strict: true);
        await live.NextReactionAsync();
        Assert.Equivalent(last, await live.NextReactionAsync(), strict: true);
        Assert.Equivalent(last, Assert.Single((await ReadAsync(sara, conversation.Id, "")).Items), strict: true);
        Assert.Equivalent(
            last, Assert.Single((await ReadAsync(sara, conversation.Id, "/changes?after=0&from=1")).Items), strict: true);
        var listed = Assert.Single((await ListAsync(sara)).Items);
        Assert.Equal((0, sent.SentAt), (listed.UnreadCount, listed.LastActivityAt));
    }

    [Fact]
    public async Task Reaction_can_be_removed_and_repeating_changes_nothing()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var sent = await SendAsync(sara, (await OpenAsync(sara, omar)).Id, "Hello");

        await ReactAsync(omar, sent, "🙏");
        var repeated = await ReactAsync(omar, sent, "🙏");
        await RemoveAsync(omar, sent);
        var removed = await RemoveAsync(omar, sent);

        Assert.Equal(1, repeated.ChangeNumber);
        Assert.Equivalent(sent with { ChangeNumber = 2 }, removed, strict: true);
    }

    [Fact]
    public async Task Deleting_a_message_removes_its_reactions()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        var sent = await SendAsync(sara, conversation.Id, "Mistake");
        await ReactAsync(omar, sent, "😮");

        using var deleted = await sara.Http.DeleteAsync(Url(sent), Token);
        deleted.EnsureSuccessStatusCode();
        using var late = await TryReactAsync(omar, sent, "😮");

        Assert.Empty(Assert.Single((await ReadAsync(omar, conversation.Id, "")).Items).Reactions);
        await ProblemAssert.HasCodeAsync(late, HttpStatusCode.NotFound, "messages.not_found");
    }

    [Fact]
    public async Task Only_visible_texts_can_be_reacted_to()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var mona = await SignedInClient.CreateAsync(factory);
        using var stranger = await SignedInClient.CreateAsync(factory);
        var group = await CreateGroupAsync(sara, "Friends", omar);
        var notice = Assert.Single((await ReadAsync(sara, group.Id, "")).Items);
        var hidden = await SendAsync(sara, group.Id, "Before Mona");
        using var added = await sara.Http.PostAsJsonAsync(
            $"/api/groups/{group.Id}/members", new AddMembersRequest([mona.UserId], ShareHistory: false), Token);
        added.EnsureSuccessStatusCode();

        using var ofNotice = await TryReactAsync(omar, notice, "👍");
        using var ofHidden = await TryReactAsync(mona, hidden, "👍");
        using var byStranger = await TryReactAsync(stranger, hidden, "👍");

        await ProblemAssert.HasCodeAsync(ofNotice, HttpStatusCode.NotFound, "messages.not_found");
        await ProblemAssert.HasCodeAsync(ofHidden, HttpStatusCode.NotFound, "messages.not_found");
        await ProblemAssert.HasCodeAsync(byStranger, HttpStatusCode.NotFound, "conversations.not_found");
    }

    [Theory]
    [InlineData("")]
    [InlineData("Hi")]
    [InlineData("👍👍")]
    [InlineData("🦄")]
    public async Task Other_reactions_are_rejected(string emoji)
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var sent = await SendAsync(sara, (await OpenAsync(sara, omar)).Id, "Hello");

        using var response = await TryReactAsync(omar, sent, emoji);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    private static string Url(MessageResponse message) =>
        $"/api/conversations/{message.ConversationId}/messages/{message.Id}";

    private static Task<HttpResponseMessage> TryReactAsync(SignedInClient client, MessageResponse message, string emoji) =>
        client.Http.PutAsJsonAsync($"{Url(message)}/reaction", new ReactRequest(emoji), Token);

    private static async Task<MessageResponse> ReactAsync(SignedInClient client, MessageResponse message, string emoji)
    {
        using var response = await TryReactAsync(client, message, emoji);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<MessageResponse>(Token))!;
    }

    private static async Task<MessageResponse> RemoveAsync(SignedInClient client, MessageResponse message)
    {
        using var response = await client.Http.DeleteAsync($"{Url(message)}/reaction", Token);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<MessageResponse>(Token))!;
    }

    private static async Task<CursorPage<MessageResponse>> ReadAsync(SignedInClient client, Guid conversationId, string path) =>
        (await client.Http.GetFromJsonAsync<CursorPage<MessageResponse>>(
            $"/api/conversations/{conversationId}/messages{path}", Token))!;
}
