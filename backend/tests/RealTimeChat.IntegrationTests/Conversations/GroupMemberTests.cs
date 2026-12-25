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

public class GroupMemberTests(DatabaseApiFactory factory)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task New_member_receives_what_follows_and_the_history_if_shared(bool shareHistory)
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var mona = await SignedInClient.CreateAsync(factory);
        var group = await CreateGroupAsync(sara, "Friends", omar);
        await SendAsync(sara, group.Id, "Before");
        await using var omarDevice = await LiveConnection.OpenAsync(factory, omar);
        await using var monaDevice = await LiveConnection.OpenAsync(factory, mona);
        var monaId = await GetIdAsync(mona);

        // Omar is a member already, which does not matter.
        using var added = await sara.Http.PostAsJsonAsync(
            $"/api/groups/{group.Id}/members",
            new AddMembersRequest([monaId, await GetIdAsync(omar), monaId], shareHistory),
            Token);

        Assert.Equal(HttpStatusCode.NoContent, added.StatusCode);
        Assert.Equal(new ConversationAddedEvent(group.Id), await monaDevice.NextAddedAsync());
        Assert.Equal(new ConversationChangedEvent(group.Id), await omarDevice.NextChangeAsync());
        var forMona = Assert.Single((await ListAsync(mona)).Items);
        Assert.Equal(new GroupResponse("Friends", 3, MemberRole.Member), forMona.Group);
        Assert.Equal(0, forMona.UnreadCount);
        string[] before = shareHistory ? ["Before"] : [];
        // Everybody sees who added her, including Mona herself.
        Assert.Equal(MessageKind.MembersAdded, forMona.LastMessage!.Kind);
        Assert.Equal(MessageKind.MembersAdded, (await monaDevice.NextMessageAsync()).Kind);
        Assert.Equal(before, await ReadAsync(mona, group.Id, "messages"));
        Assert.Equal(before, await ReadAsync(mona, group.Id, "messages/missed?after=0"));
        // Omar was there before, so adding him again hides nothing.
        Assert.Equal(["Before"], await ReadAsync(omar, group.Id, "messages"));

        await SendAsync(sara, group.Id, "After");
        Assert.Equal("After", (await monaDevice.NextMessageAsync()).Body);
        Assert.Equal(1, Assert.Single((await ListAsync(mona)).Items).UnreadCount);
        Assert.Equal(["After", .. before], await ReadAsync(mona, group.Id, "messages"));
    }

    [Fact]
    public async Task History_is_only_shared_on_request()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var mona = await SignedInClient.CreateAsync(factory);
        var group = await CreateGroupAsync(sara, "Friends", omar);
        await SendAsync(sara, group.Id, "Before");

        using var added = await sara.Http.PostAsJsonAsync(
            $"/api/groups/{group.Id}/members", new { memberIds = new[] { await GetIdAsync(mona) } }, Token);

        Assert.Equal(HttpStatusCode.NoContent, added.StatusCode);
        Assert.Empty(await ReadAsync(mona, group.Id, "messages"));
    }

    [Fact]
    public async Task Removed_member_loses_access_until_added_again()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var mona = await SignedInClient.CreateAsync(factory);
        var group = await CreateGroupAsync(sara, "Friends", omar, mona);
        await SendAsync(omar, group.Id, "Mine");
        await using var omarDevice = await LiveConnection.OpenAsync(factory, omar);
        await using var monaDevice = await LiveConnection.OpenAsync(factory, mona);
        var omarId = await GetIdAsync(omar);

        using var removed = await TryRemoveAsync(sara, group.Id, omarId);

        Assert.Equal(HttpStatusCode.NoContent, removed.StatusCode);
        Assert.Equal(new ConversationRemovedEvent(group.Id), await omarDevice.NextRemovedAsync());
        Assert.Equal(new ConversationChangedEvent(group.Id), await monaDevice.NextChangeAsync());
        using var write = await TrySendAsync(omar, group.Id, "Still here?");
        await ProblemAssert.HasCodeAsync(write, HttpStatusCode.NotFound, "conversations.not_found");
        Assert.Empty((await ListAsync(omar)).Items);
        Assert.Contains("Mine", await ReadAsync(mona, group.Id, "messages"));

        using var again = await TryRemoveAsync(sara, group.Id, omarId);
        await ProblemAssert.HasCodeAsync(again, HttpStatusCode.NotFound, "groups.member_not_found");

        // The next message only reaches the members. The first one Omar gets says that he was added.
        await SendAsync(sara, group.Id, "Without Omar");
        using var added = await TryAddAsync(sara, group.Id, omarId);
        await SendAsync(sara, group.Id, "Welcome back");
        Assert.Equal(MessageKind.MembersAdded, (await omarDevice.NextMessageAsync()).Kind);
        Assert.Equal("Welcome back", (await omarDevice.NextMessageAsync()).Body);
    }

    [Fact]
    public async Task Role_decides_who_adds_and_removes()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var mona = await SignedInClient.CreateAsync(factory);
        using var stranger = await SignedInClient.CreateAsync(factory);
        var group = await CreateGroupAsync(sara, "Friends", omar, mona);
        var (saraId, monaId, strangerId) =
            (await GetIdAsync(sara), await GetIdAsync(mona), await GetIdAsync(stranger));
        using var promoted = await TryChangeRoleAsync(sara, group.Id, await GetIdAsync(omar), "admin");

        using var addByMember = await TryAddAsync(mona, group.Id, strangerId);
        using var removeByMember = await TryRemoveAsync(mona, group.Id, saraId);
        using var removeOwner = await TryRemoveAsync(omar, group.Id, saraId);
        using var addByStranger = await TryAddAsync(stranger, group.Id, strangerId);
        using var removeByStranger = await TryRemoveAsync(stranger, group.Id, monaId);
        foreach (var response in new[] { addByMember, removeByMember, removeOwner })
        {
            await ProblemAssert.HasCodeAsync(response, HttpStatusCode.Forbidden, "groups.not_allowed");
        }

        foreach (var response in new[] { addByStranger, removeByStranger })
        {
            await ProblemAssert.HasCodeAsync(response, HttpStatusCode.NotFound, "conversations.not_found");
        }

        using var addByAdmin = await TryAddAsync(omar, group.Id, strangerId);
        using var removeByAdmin = await TryRemoveAsync(omar, group.Id, monaId);
        Assert.Equal(
            (HttpStatusCode.NoContent, HttpStatusCode.NoContent), (addByAdmin.StatusCode, removeByAdmin.StatusCode));
    }

    [Fact]
    public async Task Only_existing_people_can_be_added()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var group = await CreateGroupAsync(sara, "Friends", omar);

        using var unknown = await TryAddAsync(sara, group.Id, Guid.NewGuid());
        using var nobody = await TryAddAsync(sara, group.Id);
        using var tooMany = await TryAddAsync(
            sara, group.Id, [.. Enumerable.Range(0, 99).Select(_ => Guid.NewGuid())]);

        await ProblemAssert.HasCodeAsync(unknown, HttpStatusCode.NotFound, "users.not_found");
        Assert.Equal(HttpStatusCode.BadRequest, nobody.StatusCode);
        await ProblemAssert.HasCodeAsync(tooMany, HttpStatusCode.Conflict, "groups.full");
    }

    [Fact]
    public async Task Simultaneous_requests_add_everybody_once()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var mona = await SignedInClient.CreateAsync(factory);
        var group = await CreateGroupAsync(sara, "Friends", omar);
        var monaId = await GetIdAsync(mona);

        var responses = await Task.WhenAll(Enumerable.Range(0, 6).Select(_ => TryAddAsync(sara, group.Id, monaId)));

        Assert.All(responses, response => Assert.Equal(HttpStatusCode.NoContent, response.StatusCode));
        Assert.Equal(3, (await ListMembersAsync(sara, group.Id)).Count);
    }

    /// <summary>Reads what people wrote, without the messages of the system.</summary>
    private static async Task<IEnumerable<string>> ReadAsync(SignedInClient client, Guid groupId, string path) =>
        (await client.Http.GetFromJsonAsync<CursorPage<MessageResponse>>(
            $"/api/conversations/{groupId}/{path}", Token))!.Items
        .Where(message => message.Kind is MessageKind.Text)
        .Select(message => message.Body);

    private static Task<HttpResponseMessage> TryAddAsync(SignedInClient client, Guid groupId, params Guid[] memberIds) =>
        client.Http.PostAsJsonAsync($"/api/groups/{groupId}/members", new AddMembersRequest(memberIds, ShareHistory: true), Token);

    private static Task<HttpResponseMessage> TryRemoveAsync(SignedInClient client, Guid groupId, Guid memberId) =>
        client.Http.DeleteAsync($"/api/groups/{groupId}/members/{memberId}", Token);
}
