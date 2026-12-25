using System.Net;
using System.Net.Http.Json;
using RealTimeChat.Application.Common;
using RealTimeChat.Application.Conversations;
using RealTimeChat.IntegrationTests.Auth;
using RealTimeChat.IntegrationTests.RealTime;
using RealTimeChat.IntegrationTests.Support;
using static RealTimeChat.IntegrationTests.Conversations.ChatRequests;

namespace RealTimeChat.IntegrationTests.Conversations;

public class ReplyTests(DatabaseApiFactory factory)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Reply_shows_the_beginning_of_the_message_it_answers()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        await using var live = await LiveConnection.OpenAsync(factory, sara);
        var question = await SendAsync(sara, conversation.Id, new string('س', 300));

        var answer = await SendAsync(omar, conversation.Id, "Yes", replyToId: question.Id);

        Assert.Equal(
            new RepliedMessageResponse(question.Id, 1, sara.UserId, sara.User.DisplayName, new string('س', 200), null),
            answer.ReplyTo);
        Assert.Null(question.ReplyTo);
        await live.NextMessageAsync();
        Assert.Equivalent(answer, await live.NextMessageAsync(), strict: true);
        Assert.Equivalent(answer, (await ReadAsync(sara, conversation.Id))[0], strict: true);
        Assert.Equivalent(answer, Assert.Single((await ListAsync(sara)).Items).LastMessage, strict: true);
    }

    [Fact]
    public async Task Repeated_request_must_answer_the_same_message()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        var question = await SendAsync(sara, conversation.Id, "Where?");
        var clientId = Guid.NewGuid();
        var answer = await SendAsync(omar, conversation.Id, "Here", clientId, question.Id);

        var repeated = await SendAsync(omar, conversation.Id, "Here", clientId, question.Id);
        using var other = await TrySendAsync(omar, conversation.Id, "Here", clientId);

        Assert.Equivalent(answer, repeated, strict: true);
        await ProblemAssert.HasCodeAsync(other, HttpStatusCode.Conflict, "messages.client_id_reused");
    }

    [Fact]
    public async Task Only_texts_of_the_same_conversation_can_be_answered()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        var group = await CreateGroupAsync(sara, "Friends", omar);
        var elsewhere = await SendAsync(sara, conversation.Id, "Hello");
        var notice = Assert.Single(await ReadAsync(sara, group.Id));

        foreach (var id in new[] { elsewhere.Id, notice.Id, Guid.NewGuid() })
        {
            using var response = await TrySendAsync(omar, group.Id, "Hi", replyToId: id);
            await ProblemAssert.HasCodeAsync(response, HttpStatusCode.NotFound, "messages.reply_not_found");
        }
    }

    [Fact]
    public async Task Reply_does_not_reveal_a_hidden_message()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var mona = await SignedInClient.CreateAsync(factory);
        var group = await CreateGroupAsync(sara, "Friends", omar);
        var secret = await SendAsync(sara, group.Id, "Secret");
        using var added = await sara.Http.PostAsJsonAsync(
            $"/api/groups/{group.Id}/members", new AddMembersRequest([mona.UserId], ShareHistory: false), Token);
        Assert.Equal(HttpStatusCode.NoContent, added.StatusCode);
        await using var monaLive = await LiveConnection.OpenAsync(factory, mona);
        await using var omarLive = await LiveConnection.OpenAsync(factory, omar);

        var answer = await SendAsync(omar, group.Id, "I know", replyToId: secret.Id);
        using var guessed = await TrySendAsync(mona, group.Id, "What?", replyToId: secret.Id);

        var hidden = new RepliedMessageResponse(secret.Id, secret.Number, null, null, null, null);
        Assert.Equal("Secret", answer.ReplyTo!.Body);
        Assert.Equal(answer.ReplyTo, (await omarLive.NextMessageAsync()).ReplyTo);
        Assert.Equal(hidden, (await monaLive.NextMessageAsync()).ReplyTo);
        Assert.Equal(hidden, (await ReadAsync(mona, group.Id))[0].ReplyTo);
        Assert.Equal(hidden, Assert.Single((await ListAsync(mona)).Items).LastMessage!.ReplyTo);
        await ProblemAssert.HasCodeAsync(guessed, HttpStatusCode.NotFound, "messages.reply_not_found");
    }

    private static async Task<IReadOnlyList<MessageResponse>> ReadAsync(SignedInClient client, Guid conversationId) =>
        (await client.Http.GetFromJsonAsync<CursorPage<MessageResponse>>(
            $"/api/conversations/{conversationId}/messages", Token))!.Items;
}
