using System.Net.Http.Json;
using RealTimeChat.Application.Common;
using RealTimeChat.Application.Conversations;
using RealTimeChat.Domain.Conversations;
using RealTimeChat.IntegrationTests.Auth;
using RealTimeChat.IntegrationTests.RealTime;
using static RealTimeChat.IntegrationTests.Conversations.ChatRequests;

namespace RealTimeChat.IntegrationTests.Conversations;

public class SystemMessageTests(DatabaseApiFactory factory)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Every_change_to_a_group_becomes_a_message()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var mona = await SignedInClient.CreateAsync(factory);
        var (saraId, omarId, monaId) = (await GetIdAsync(sara), await GetIdAsync(omar), await GetIdAsync(mona));
        var group = await CreateGroupAsync(sara, "Friends", omar);
        var url = $"/api/groups/{group.Id}";

        await SucceedAsync(sara.Http.PutAsJsonAsync(url, new UpdateGroupRequest("Family"), Token));
        await SucceedAsync(sara.Http.PostAsJsonAsync($"{url}/members", new AddMembersRequest([monaId], true), Token));
        await SucceedAsync(TryChangeRoleAsync(sara, group.Id, omarId, "admin"));
        await SucceedAsync(TryChangeRoleAsync(sara, group.Id, omarId, "member"));
        await SucceedAsync(sara.Http.DeleteAsync($"{url}/members/{monaId}", Token));
        await SucceedAsync(sara.Http.PutAsJsonAsync($"{url}/owner", new TransferOwnershipRequest(omarId), Token));
        await SucceedAsync(sara.Http.PostAsync($"{url}/leave", content: null, Token));

        // Oldest first. Sara and Mona are still named, although they are gone.
        var messages = await ReadAsync(omar, group.Id);
        Assert.Equal(
            [
                (MessageKind.GroupCreated, "Friends", omarId),
                (MessageKind.GroupRenamed, "Family", null),
                (MessageKind.MembersAdded, "", monaId),
                (MessageKind.AdminAdded, "", omarId),
                (MessageKind.AdminRemoved, "", omarId),
                (MessageKind.MemberRemoved, "", monaId),
                (MessageKind.OwnerChanged, "", omarId),
                (MessageKind.MemberLeft, "", null),
            ],
            messages.Select(item => (item.Kind, item.Body, item.AffectedUsers.SingleOrDefault()?.Id)));
        Assert.All(messages, message => Assert.Equal(saraId, message.SenderId));
        Assert.All(messages, message => Assert.NotEmpty(message.SenderName));
        Assert.All(messages.SelectMany(message => message.AffectedUsers), user => Assert.NotEmpty(user.DisplayName));
        Assert.Equal(Enumerable.Range(1, 8), messages.Select(message => (int)message.Number));
    }

    [Fact]
    public async Task Changes_arrive_live_but_do_not_count_as_unread()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var group = await CreateGroupAsync(sara, "Friends", omar);
        await using var omarDevice = await LiveConnection.OpenAsync(factory, omar);

        await SucceedAsync(sara.Http.PutAsJsonAsync($"/api/groups/{group.Id}", new UpdateGroupRequest("Family"), Token));

        var live = await omarDevice.NextMessageAsync();
        Assert.Equal((MessageKind.GroupRenamed, "Family", 2), (live.Kind, live.Body, live.Number));
        var forOmar = Assert.Single((await ListAsync(omar)).Items);
        Assert.Equivalent(live, forOmar.LastMessage, strict: true);
        Assert.Equal(0, forOmar.UnreadCount);

        await SendAsync(sara, group.Id, "Hello");
        Assert.Equal(1, Assert.Single((await ListAsync(omar)).Items).UnreadCount);
    }

    [Fact]
    public async Task Requests_that_change_nothing_write_nothing()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var group = await CreateGroupAsync(sara, "Friends", omar);
        var (saraId, omarId) = (await GetIdAsync(sara), await GetIdAsync(omar));
        var url = $"/api/groups/{group.Id}";

        await SucceedAsync(sara.Http.PutAsJsonAsync(url, new UpdateGroupRequest(" Friends "), Token));
        await SucceedAsync(sara.Http.PostAsJsonAsync($"{url}/members", new AddMembersRequest([omarId], true), Token));
        await SucceedAsync(TryChangeRoleAsync(sara, group.Id, omarId, "member"));
        await SucceedAsync(sara.Http.PutAsJsonAsync($"{url}/owner", new TransferOwnershipRequest(saraId), Token));

        Assert.Equal(MessageKind.GroupCreated, Assert.Single(await ReadAsync(omar, group.Id)).Kind);
    }

    private static async Task SucceedAsync(Task<HttpResponseMessage> request)
    {
        using var response = await request;
        response.EnsureSuccessStatusCode();
    }

    private static async Task<IReadOnlyList<MessageResponse>> ReadAsync(SignedInClient client, Guid groupId) =>
        (await client.Http.GetFromJsonAsync<CursorPage<MessageResponse>>(
            $"/api/conversations/{groupId}/messages/missed?after=0", Token))!.Items;
}
