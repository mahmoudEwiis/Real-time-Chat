using RealTimeChat.Application.Conversations;
using RealTimeChat.IntegrationTests.Auth;
using static RealTimeChat.IntegrationTests.Conversations.ChatRequests;

namespace RealTimeChat.IntegrationTests.RealTime;

public class TypingTests(DatabaseApiFactory factory)
{
    [Fact]
    public async Task Only_the_other_person_is_told_and_not_too_often()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        await using var saraDevice = await LiveConnection.OpenAsync(factory, sara);
        await using var omarDevice = await LiveConnection.OpenAsync(factory, omar);

        await saraDevice.SendTypingAsync(conversation.Id);
        await saraDevice.SendTypingAsync(conversation.Id);

        // The message comes last, so everything before it has been received as well.
        await SendAsync(sara, conversation.Id, "Hello");
        await omarDevice.NextMessageAsync();
        await saraDevice.NextMessageAsync();
        Assert.Equal([new TypingEvent(conversation.Id, await GetIdAsync(sara))], omarDevice.ReadTyping());
        Assert.Empty(saraDevice.ReadTyping());
    }

    [Fact]
    public async Task Strangers_cannot_announce_anything()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var stranger = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        await using var omarDevice = await LiveConnection.OpenAsync(factory, omar);
        await using var strangerDevice = await LiveConnection.OpenAsync(factory, stranger);

        await strangerDevice.SendTypingAsync(conversation.Id);

        await SendAsync(sara, conversation.Id, "Hello");
        await omarDevice.NextMessageAsync();
        Assert.Empty(omarDevice.ReadTyping());
    }
}
