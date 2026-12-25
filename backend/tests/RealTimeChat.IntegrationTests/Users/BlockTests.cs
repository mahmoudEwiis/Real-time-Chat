using System.Net;
using System.Net.Http.Json;
using RealTimeChat.Application.Common;
using RealTimeChat.Application.Conversations;
using RealTimeChat.Application.Presence;
using RealTimeChat.Application.Users;
using RealTimeChat.IntegrationTests.Auth;
using RealTimeChat.IntegrationTests.RealTime;
using RealTimeChat.IntegrationTests.Support;
using static RealTimeChat.IntegrationTests.Conversations.ChatRequests;

namespace RealTimeChat.IntegrationTests.Users;

public class BlockTests(DatabaseApiFactory factory)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Blocked_people_are_listed_until_they_are_unblocked()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var mona = await SignedInClient.CreateAsync(factory);

        await BlockAsync(sara, omar);
        await BlockAsync(sara, mona);
        await BlockAsync(sara, omar);

        Assert.Equal(
            [mona.User.UserName, omar.User.UserName], (await ListBlockedAsync(sara)).Select(user => user.UserName));
        Assert.Empty(await ListBlockedAsync(omar));

        await UnblockAsync(sara, omar);
        await UnblockAsync(sara, omar);

        Assert.Equal(mona.User.UserName, Assert.Single(await ListBlockedAsync(sara)).UserName);
    }

    [Fact]
    public async Task Only_another_existing_user_can_be_blocked()
    {
        using var sara = await SignedInClient.CreateAsync(factory);

        using var self = await sara.Http.PutAsync(BlockUrl(await GetIdAsync(sara)), content: null, Token);
        using var nobody = await sara.Http.PutAsync(BlockUrl(Guid.NewGuid()), content: null, Token);

        await ProblemAssert.HasCodeAsync(self, HttpStatusCode.BadRequest, "users.cannot_block_self");
        await ProblemAssert.HasCodeAsync(nobody, HttpStatusCode.NotFound, "users.not_found");
    }

    [Fact]
    public async Task Nobody_can_write_in_either_direction_until_the_block_ends()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        var clientId = Guid.NewGuid();
        var bySara = await SendAsync(sara, conversation.Id, "Hello", clientId);
        var byOmar = await SendAsync(omar, conversation.Id, "Hi");
        using (await ReactAsync(omar, bySara, "👍"))
        {
        }

        await BlockAsync(sara, omar);

        using (var fromSara = await TrySendAsync(sara, conversation.Id, "One more"))
        using (var fromOmar = await TrySendAsync(omar, conversation.Id, "Why?"))
        using (var edit = await omar.Http.PutAsJsonAsync(
            $"{MessageUrl(byOmar)}/body", new EditMessageRequest("Why?"), Token))
        using (var reaction = await ReactAsync(omar, bySara, "😢"))
        {
            foreach (var response in new[] { fromSara, fromOmar, edit, reaction })
            {
                await ProblemAssert.HasCodeAsync(response, HttpStatusCode.Forbidden, "conversations.blocked");
            }
        }

        // A device that did not get the answer to a message from before still finds it.
        Assert.Equal(bySara.Id, (await SendAsync(sara, conversation.Id, "Hello", clientId)).Id);

        // The history stays, and everybody can take back what they wrote.
        Assert.Equal("Hi", Assert.Single((await ListAsync(sara)).Items).LastMessage!.Body);
        using (var undone = await omar.Http.DeleteAsync($"{MessageUrl(bySara)}/reaction", Token))
        using (var deleted = await omar.Http.DeleteAsync(MessageUrl(byOmar), Token))
        {
            Assert.Equal(HttpStatusCode.OK, undone.StatusCode);
            Assert.Equal(HttpStatusCode.OK, deleted.StatusCode);
        }

        await UnblockAsync(sara, omar);
        await SendAsync(omar, conversation.Id, "Thanks");
    }

    [Fact]
    public async Task Only_the_one_who_blocked_sees_who_did_it_and_can_take_it_back()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var before = await OpenAsync(sara, omar);
        Assert.Equal((false, true), (before.IsPartnerBlocked, before.CanWrite));

        await BlockAsync(sara, omar);
        await UnblockAsync(omar, sara);

        var bySara = await OpenAsync(sara, omar);
        var byOmar = await OpenAsync(omar, sara);
        Assert.Equal((true, false), (bySara.IsPartnerBlocked, bySara.CanWrite));
        Assert.Equal((false, false), (byOmar.IsPartnerBlocked, byOmar.CanWrite));
    }

    [Fact]
    public async Task New_conversation_cannot_be_started()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var (saraId, omarId) = (await GetIdAsync(sara), await GetIdAsync(omar));
        await BlockAsync(sara, omar);

        using var bySara = await sara.Http.PutAsync(DirectUrl(omarId), content: null, Token);
        using var byOmar = await omar.Http.PutAsync(DirectUrl(saraId), content: null, Token);

        await ProblemAssert.HasCodeAsync(bySara, HttpStatusCode.Forbidden, "conversations.blocked");
        await ProblemAssert.HasCodeAsync(byOmar, HttpStatusCode.Forbidden, "conversations.blocked");
    }

    [Fact]
    public async Task Neither_finds_the_other_or_adds_them_to_a_group()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var mona = await SignedInClient.CreateAsync(factory);
        await BlockAsync(sara, omar);

        foreach (var (user, other) in new[] { (sara, omar), (omar, sara) })
        {
            var otherId = await GetIdAsync(other);
            Assert.Empty(await FindAsync(user, other));

            using var created = await user.Http.PostAsJsonAsync(
                "/api/groups", new CreateGroupRequest("Trip", [otherId]), Token);
            await ProblemAssert.HasCodeAsync(created, HttpStatusCode.Forbidden, "groups.cannot_add");

            var group = await CreateGroupAsync(user, "Trip", mona);
            using var added = await user.Http.PostAsJsonAsync(
                $"/api/groups/{group.Id}/members", new { memberIds = new[] { otherId }, shareHistory = false }, Token);
            await ProblemAssert.HasCodeAsync(added, HttpStatusCode.Forbidden, "groups.cannot_add");
        }

        Assert.Single(await FindAsync(mona, omar));
    }

    [Fact]
    public async Task Groups_that_both_are_in_stay_as_they_are()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var group = await CreateGroupAsync(sara, "Work", omar);

        await BlockAsync(sara, omar);

        await SendAsync(omar, group.Id, "Meeting at ten");
        var seen = Assert.Single((await ListAsync(sara)).Items);
        Assert.Equal("Meeting at ten", seen.LastMessage!.Body);
        Assert.Equal((false, true), (seen.IsPartnerBlocked, seen.CanWrite));
    }

    [Fact]
    public async Task Presence_and_typing_are_hidden_and_open_devices_are_told()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var mona = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        await SendAsync(sara, conversation.Id, "Hello");
        await OpenAsync(omar, mona);
        await using var omarDevice = await LiveConnection.OpenAsync(factory, omar);

        await BlockAsync(sara, omar);
        Assert.Equal(conversation.Id, (await omarDevice.NextChangeAsync()).ConversationId);

        await using var saraDevice = await LiveConnection.OpenAsync(factory, sara);
        await using var monaDevice = await LiveConnection.OpenAsync(factory, mona);
        await saraDevice.SendTypingAsync(conversation.Id);

        // Changes are announced in order, so Sara's would have come first.
        Assert.Equal(await GetIdAsync(mona), (await omarDevice.NextPresenceAsync()).UserId);
        Assert.Null((await OpenAsync(omar, sara)).PartnerPresence);
        Assert.Null((await OpenAsync(sara, omar)).PartnerPresence);

        await UnblockAsync(sara, omar);
        await omarDevice.NextChangeAsync();
        Assert.Empty(omarDevice.ReadTyping());
        Assert.Equal(new PresenceResponse(true, null), (await OpenAsync(omar, sara)).PartnerPresence);
    }

    [Fact]
    public async Task Nobody_learns_about_a_conversation_without_messages()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var mona = await SignedInClient.CreateAsync(factory);
        await OpenAsync(sara, omar);
        var known = await OpenAsync(mona, omar);
        await SendAsync(mona, known.Id, "Hello");
        await using var omarDevice = await LiveConnection.OpenAsync(factory, omar);

        await BlockAsync(sara, omar);
        await BlockAsync(mona, omar);

        // The first one would have come first.
        Assert.Equal(known.Id, (await omarDevice.NextChangeAsync()).ConversationId);
    }

    private static string BlockUrl(Guid userId) => $"/api/blocks/{userId}";

    private static string MessageUrl(MessageResponse message) =>
        $"/api/conversations/{message.ConversationId}/messages/{message.Id}";

    private static Task<HttpResponseMessage> ReactAsync(SignedInClient client, MessageResponse message, string emoji) =>
        client.Http.PutAsJsonAsync($"{MessageUrl(message)}/reaction", new ReactRequest(emoji), Token);

    private static async Task BlockAsync(SignedInClient client, SignedInClient other)
    {
        using var response = await client.Http.PutAsync(BlockUrl(await GetIdAsync(other)), content: null, Token);
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
    }

    private static async Task UnblockAsync(SignedInClient client, SignedInClient other)
    {
        using var response = await client.Http.DeleteAsync(BlockUrl(await GetIdAsync(other)), Token);
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
    }

    private static async Task<IReadOnlyList<UserProfileResponse>> ListBlockedAsync(SignedInClient client) =>
        (await client.Http.GetFromJsonAsync<IReadOnlyList<UserProfileResponse>>("/api/blocks", Token))!;

    private static async Task<IReadOnlyList<UserProfileResponse>> FindAsync(SignedInClient client, SignedInClient other) =>
        (await client.Http.GetFromJsonAsync<CursorPage<UserProfileResponse>>(
            $"/api/users?query={other.User.UserName}", Token))!.Items;
}
