using System.Net;
using System.Net.Http.Json;
using RealTimeChat.Application.Common;
using RealTimeChat.Application.Conversations;
using RealTimeChat.Domain.Conversations;
using RealTimeChat.IntegrationTests.Auth;
using RealTimeChat.IntegrationTests.RealTime;
using RealTimeChat.IntegrationTests.Support;
using static RealTimeChat.IntegrationTests.Conversations.ChatRequests;

namespace RealTimeChat.IntegrationTests.Conversations;

public class EditMessageTests(DatabaseApiFactory factory)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Edited_text_reaches_everybody_and_is_marked()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        var sent = await SendAsync(sara, conversation.Id, "Helo");
        await using var live = await LiveConnection.OpenAsync(factory, omar);

        var edited = await EditAsync(sara, sent, " Hello ");

        Assert.Null(sent.EditedAt);
        Assert.NotNull(edited.EditedAt);
        Assert.Equivalent(
            sent with { Body = "Hello", EditedAt = edited.EditedAt, ChangeNumber = 1 }, edited, strict: true);
        Assert.Equivalent(edited, await live.NextEditAsync(), strict: true);
        var listed = Assert.Single((await ListAsync(omar)).Items);
        Assert.Equivalent(edited, listed.LastMessage, strict: true);
        Assert.Equal((1, sent.SentAt), (listed.UnreadCount, listed.LastActivityAt));
    }

    [Fact]
    public async Task Same_text_is_not_a_change()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var sent = await SendAsync(sara, (await OpenAsync(sara, omar)).Id, "Hello");

        var same = await EditAsync(sara, sent, "Hello");

        Assert.Equivalent(sent, same, strict: true);
    }

    [Fact]
    public async Task Only_the_author_can_edit_a_text()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var stranger = await SignedInClient.CreateAsync(factory);
        var group = await CreateGroupAsync(sara, "Friends", omar);
        var notice = Assert.Single((await ReadAsync(sara, group.Id, "")).Items);
        var sent = await SendAsync(omar, group.Id, "Hello");
        var elsewhere = await OpenAsync(sara, omar);

        using var byOwner = await TryEditAsync(sara, group.Id, sent.Id, "Bye");
        using var ofNotice = await TryEditAsync(sara, group.Id, notice.Id, "Bye");
        using var byStranger = await TryEditAsync(stranger, group.Id, sent.Id, "Bye");
        using var wrongPlace = await TryEditAsync(omar, elsewhere.Id, sent.Id, "Bye");
        using var empty = await TryEditAsync(omar, group.Id, sent.Id, " ");
        using var tooLong = await TryEditAsync(omar, group.Id, sent.Id, new string('a', Message.BodyMaxLength + 1));

        await ProblemAssert.HasCodeAsync(byOwner, HttpStatusCode.Forbidden, "messages.not_editable");
        await ProblemAssert.HasCodeAsync(ofNotice, HttpStatusCode.Forbidden, "messages.not_editable");
        await ProblemAssert.HasCodeAsync(byStranger, HttpStatusCode.NotFound, "conversations.not_found");
        await ProblemAssert.HasCodeAsync(wrongPlace, HttpStatusCode.NotFound, "messages.not_found");
        Assert.Equal((HttpStatusCode.BadRequest, HttpStatusCode.BadRequest), (empty.StatusCode, tooLong.StatusCode));
        Assert.Equal("Hello", (await ReadAsync(omar, group.Id, "")).Items[0].Body);
    }

    [Fact]
    public async Task Device_can_ask_for_the_changes_it_missed()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        var sent = new List<MessageResponse>();
        foreach (var body in new[] { "0", "1", "2", "3" })
        {
            sent.Add(await SendAsync(sara, conversation.Id, body));
        }

        await SendAsync(omar, conversation.Id, "About 1", replyToId: sent[1].Id);
        await EditAsync(sara, sent[3], "3a");
        await EditAsync(sara, sent[0], "0a");
        await EditAsync(sara, sent[1], "1a");
        await EditAsync(sara, sent[2], "2a");
        await EditAsync(sara, sent[3], "3b");

        // The device has the messages from number 3 on. The second one is quoted by one of them.
        var first = await ReadAsync(omar, conversation.Id, "/changes?after=1&from=3&limit=2");
        var second = await ReadAsync(omar, conversation.Id, $"/changes?after={first.NextCursor}&from=3&limit=2");

        Assert.Equal(["1a", "2a"], first.Items.Select(message => message.Body));
        Assert.Equal(["3b"], second.Items.Select(message => message.Body));
        Assert.Null(second.NextCursor);
    }

    [Fact]
    public async Task Simultaneous_changes_have_different_numbers()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        var sent = new List<MessageResponse>();
        for (var number = 1; number <= 8; number++)
        {
            sent.Add(await SendAsync(sara, conversation.Id, $"Text {number}"));
        }

        // Different messages, because an answer can already contain a later change of the same one.
        var edited = await Task.WhenAll(sent.Select(message => EditAsync(sara, message, "Edited")));

        Assert.Equal(Enumerable.Range(1, 8).Select(number => (long)number), edited.Select(item => item.ChangeNumber).Order());
    }

    [Fact]
    public async Task Hidden_messages_stay_hidden_when_they_change()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var mona = await SignedInClient.CreateAsync(factory);
        var group = await CreateGroupAsync(sara, "Friends", omar);
        var secret = await SendAsync(sara, group.Id, "Secret");
        using var added = await sara.Http.PostAsJsonAsync(
            $"/api/groups/{group.Id}/members", new AddMembersRequest([mona.UserId], ShareHistory: false), Token);
        added.EnsureSuccessStatusCode();
        var answer = await SendAsync(sara, group.Id, "Answr", replyToId: secret.Id);
        await using var live = await LiveConnection.OpenAsync(factory, mona);

        await EditAsync(sara, secret, "Top secret");
        await EditAsync(sara, answer, "Answer");

        // Events arrive in order, so the first one would be the secret if it had been delivered.
        var received = await live.NextEditAsync();
        Assert.Equal("Answer", received.Body);
        Assert.Null(received.ReplyTo!.Body);
        var change = Assert.Single((await ReadAsync(mona, group.Id, "/changes?after=0&from=1")).Items);
        Assert.Equal(answer.Id, change.Id);
        Assert.Null(change.ReplyTo!.Body);
        Assert.Equal("Top secret", (await ReadAsync(sara, group.Id, "")).Items[0].ReplyTo!.Body);
    }

    [Theory]
    [InlineData("")]
    [InlineData("after=0")]
    [InlineData("after=-1&from=1")]
    [InlineData("after=0&from=0")]
    [InlineData("after=0&from=1&limit=101")]
    public async Task Invalid_request_for_changes_is_rejected(string queryString)
    {
        using var sara = await SignedInClient.CreateAsync(factory);

        using var response = await sara.Http.GetAsync(
            $"/api/conversations/{Guid.NewGuid()}/messages/changes?{queryString}", Token);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    private static Task<HttpResponseMessage> TryEditAsync(
        SignedInClient client,
        Guid conversationId,
        Guid messageId,
        string body) =>
        client.Http.PutAsJsonAsync(
            $"/api/conversations/{conversationId}/messages/{messageId}/body", new EditMessageRequest(body), Token);

    private static async Task<MessageResponse> EditAsync(SignedInClient client, MessageResponse message, string body)
    {
        using var response = await TryEditAsync(client, message.ConversationId, message.Id, body);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<MessageResponse>(Token))!;
    }

    private static async Task<CursorPage<MessageResponse>> ReadAsync(SignedInClient client, Guid conversationId, string path) =>
        (await client.Http.GetFromJsonAsync<CursorPage<MessageResponse>>(
            $"/api/conversations/{conversationId}/messages{path}", Token))!;
}
