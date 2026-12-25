using System.Net;
using RealTimeChat.Domain.Conversations;
using RealTimeChat.IntegrationTests.Auth;
using RealTimeChat.IntegrationTests.Support;
using static RealTimeChat.IntegrationTests.Conversations.ChatRequests;

namespace RealTimeChat.IntegrationTests.Conversations;

public class SendMessageTests(DatabaseApiFactory factory)
{
    [Fact]
    public async Task Message_reaches_the_other_person()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        var clientId = Guid.NewGuid();

        var sent = await SendAsync(sara, conversation.Id, "  أهلا\nيا عمر 👋 ", clientId);

        Assert.Equal("أهلا\nيا عمر 👋", sent.Body);
        Assert.Equal(clientId, sent.ClientId);
        Assert.Equal(1, sent.Number);
        Assert.Equal(await GetIdAsync(sara), sent.SenderId);
        var received = Assert.Single((await ListAsync(omar)).Items);
        Assert.Equivalent(sent, received.LastMessage, strict: true);
        Assert.Equal(sent.SentAt, received.LastActivityAt);
    }

    [Fact]
    public async Task Repeating_a_request_returns_the_first_message()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        var clientId = Guid.NewGuid();
        var first = await SendAsync(sara, conversation.Id, "Hello", clientId);
        await SendAsync(omar, conversation.Id, "Hi");

        var repeated = await SendAsync(sara, conversation.Id, "Hello", clientId);

        Assert.Equivalent(first, repeated, strict: true);
        Assert.Equal(3, (await SendAsync(sara, conversation.Id, "Next")).Number);
    }

    [Fact]
    public async Task Simultaneous_repeats_send_one_message()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        var clientId = Guid.NewGuid();

        var sent = await Task.WhenAll(
            Enumerable.Range(0, 8).Select(_ => SendAsync(sara, conversation.Id, "Hello", clientId)));

        Assert.All(sent, message => Assert.Equivalent(sent[0], message, strict: true));
        Assert.Equal(2, (await SendAsync(sara, conversation.Id, "Next")).Number);
    }

    [Fact]
    public async Task Simultaneous_messages_are_numbered_without_gaps()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);

        var sent = await Task.WhenAll(Enumerable.Range(0, 20).Select(index =>
            SendAsync(index % 2 == 0 ? sara : omar, conversation.Id, $"Message {index}")));

        Assert.Equal(
            Enumerable.Range(1, 20).Select(number => (long)number),
            sent.Select(message => message.Number).Order());
    }

    [Fact]
    public async Task Client_id_cannot_be_used_for_a_different_message()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var mona = await SignedInClient.CreateAsync(factory);
        var withOmar = await OpenAsync(sara, omar);
        var withMona = await OpenAsync(sara, mona);
        var clientId = Guid.NewGuid();
        await SendAsync(sara, withOmar.Id, "Hello", clientId);

        using var otherText = await TrySendAsync(sara, withOmar.Id, "Bye", clientId);
        using var otherConversation = await TrySendAsync(sara, withMona.Id, "Hello", clientId);

        await ProblemAssert.HasCodeAsync(otherText, HttpStatusCode.Conflict, "messages.client_id_reused");
        await ProblemAssert.HasCodeAsync(otherConversation, HttpStatusCode.Conflict, "messages.client_id_reused");
        Assert.Equal(1, (await SendAsync(sara, withMona.Id, "Hello")).Number);
    }

    [Fact]
    public async Task Only_members_can_send()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var stranger = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);

        using var toOthers = await TrySendAsync(stranger, conversation.Id, "Hello");
        using var toNowhere = await TrySendAsync(sara, Guid.NewGuid(), "Hello");

        await ProblemAssert.HasCodeAsync(toOthers, HttpStatusCode.NotFound, "conversations.not_found");
        await ProblemAssert.HasCodeAsync(toNowhere, HttpStatusCode.NotFound, "conversations.not_found");
        Assert.Empty((await ListAsync(omar)).Items);
    }

    [Fact]
    public async Task Invalid_text_is_rejected()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        string[] invalid = ["", " \n ", "a\0b", new('a', Message.BodyMaxLength + 1)];

        foreach (var body in invalid)
        {
            using var response = await TrySendAsync(sara, conversation.Id, body);
            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        }

        Assert.Equal(1, (await SendAsync(sara, conversation.Id, new string('a', Message.BodyMaxLength))).Number);
    }
}
