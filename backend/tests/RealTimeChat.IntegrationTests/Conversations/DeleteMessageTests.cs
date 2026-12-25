using System.Net;
using System.Net.Http.Json;
using RealTimeChat.Application.Common;
using RealTimeChat.Application.Conversations;
using RealTimeChat.IntegrationTests.Auth;
using RealTimeChat.IntegrationTests.RealTime;
using RealTimeChat.IntegrationTests.Support;
using static RealTimeChat.IntegrationTests.Conversations.ChatRequests;

namespace RealTimeChat.IntegrationTests.Conversations;

public class DeleteMessageTests(DatabaseApiFactory factory)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Deleted_text_disappears_for_everybody()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        await SendAsync(sara, conversation.Id, "First");
        var sent = await SendAsync(sara, conversation.Id, "Mistake");
        await using var live = await LiveConnection.OpenAsync(factory, omar);

        var deleted = await DeleteAsync(sara, sent);

        Assert.NotNull(deleted.DeletedAt);
        Assert.Equivalent(
            sent with { Body = "", DeletedAt = deleted.DeletedAt, ChangeNumber = 1 }, deleted, strict: true);
        Assert.Equivalent(deleted, await live.NextDeletionAsync(), strict: true);
        Assert.Equivalent(deleted, (await ReadAsync(omar, conversation.Id, "")).Items[0], strict: true);
        Assert.Equivalent(
            deleted, Assert.Single((await ReadAsync(omar, conversation.Id, "/changes?after=0&from=1")).Items), strict: true);
        var listed = Assert.Single((await ListAsync(omar)).Items);
        Assert.Equivalent(deleted, listed.LastMessage, strict: true);
        Assert.Equal((1, sent.SentAt), (listed.UnreadCount, listed.LastActivityAt));
    }

    [Fact]
    public async Task Replies_do_not_reveal_a_deleted_message()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        var secret = await SendAsync(sara, conversation.Id, "Secret");
        await SendAsync(omar, conversation.Id, "Really?", replyToId: secret.Id);

        await DeleteAsync(sara, secret);

        var reply = (await ReadAsync(sara, conversation.Id, "")).Items[0].ReplyTo;
        Assert.Equal(new RepliedMessageResponse(secret.Id, secret.Number, null, null, null, null), reply);
        using var late = await TrySendAsync(omar, conversation.Id, "Why?", replyToId: secret.Id);
        await ProblemAssert.HasCodeAsync(late, HttpStatusCode.NotFound, "messages.reply_not_found");
    }

    [Fact]
    public async Task Repeated_requests_change_nothing()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        var sent = await SendAsync(sara, conversation.Id, "Mistake");

        var first = await DeleteAsync(sara, sent);
        var second = await DeleteAsync(sara, sent);
        // Another device may still be sending it, because it did not get the answer.
        var sentAgain = await SendAsync(sara, conversation.Id, "Mistake", sent.ClientId);
        using var edit = await sara.Http.PutAsJsonAsync($"{Url(sent)}/body", new EditMessageRequest("Back"), Token);

        Assert.Equivalent(first, second, strict: true);
        Assert.Equivalent(first, sentAgain, strict: true);
        await ProblemAssert.HasCodeAsync(edit, HttpStatusCode.NotFound, "messages.not_found");
    }

    [Fact]
    public async Task Only_the_author_can_delete_a_text()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var stranger = await SignedInClient.CreateAsync(factory);
        var group = await CreateGroupAsync(sara, "Friends", omar);
        var notice = Assert.Single((await ReadAsync(sara, group.Id, "")).Items);
        var sent = await SendAsync(omar, group.Id, "Hello");
        var elsewhere = await OpenAsync(sara, omar);

        using var byOwner = await sara.Http.DeleteAsync(Url(sent), Token);
        using var ofNotice = await sara.Http.DeleteAsync(Url(notice), Token);
        using var byStranger = await stranger.Http.DeleteAsync(Url(sent), Token);
        using var wrongPlace = await omar.Http.DeleteAsync(Url(sent with { ConversationId = elsewhere.Id }), Token);

        await ProblemAssert.HasCodeAsync(byOwner, HttpStatusCode.Forbidden, "messages.not_deletable");
        await ProblemAssert.HasCodeAsync(ofNotice, HttpStatusCode.Forbidden, "messages.not_deletable");
        await ProblemAssert.HasCodeAsync(byStranger, HttpStatusCode.NotFound, "conversations.not_found");
        await ProblemAssert.HasCodeAsync(wrongPlace, HttpStatusCode.NotFound, "messages.not_found");
        Assert.Equal("Hello", (await ReadAsync(omar, group.Id, "")).Items[0].Body);
    }

    private static string Url(MessageResponse message) =>
        $"/api/conversations/{message.ConversationId}/messages/{message.Id}";

    private static async Task<MessageResponse> DeleteAsync(SignedInClient client, MessageResponse message)
    {
        using var response = await client.Http.DeleteAsync(Url(message), Token);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<MessageResponse>(Token))!;
    }

    private static async Task<CursorPage<MessageResponse>> ReadAsync(SignedInClient client, Guid conversationId, string path) =>
        (await client.Http.GetFromJsonAsync<CursorPage<MessageResponse>>(
            $"/api/conversations/{conversationId}/messages{path}", Token))!;
}
