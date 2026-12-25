using System.Net;
using System.Net.Http.Json;
using RealTimeChat.Application.Conversations;
using RealTimeChat.Domain.Conversations;
using RealTimeChat.IntegrationTests.Auth;
using RealTimeChat.IntegrationTests.RealTime;
using RealTimeChat.IntegrationTests.Support;
using static RealTimeChat.IntegrationTests.Conversations.ChatRequests;

namespace RealTimeChat.IntegrationTests.Conversations;

public class CreateGroupTests(DatabaseApiFactory factory)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Group_appears_for_every_member_and_carries_messages()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var mona = await SignedInClient.CreateAsync(factory);
        var (saraId, omarId, monaId) = (await GetIdAsync(sara), await GetIdAsync(omar), await GetIdAsync(mona));

        // Repeated people, and the creator, count once.
        using var response = await TryCreateAsync(sara, "  Friends  ", omarId, monaId, omarId, saraId);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var group = (await response.Content.ReadFromJsonAsync<ConversationResponse>(Token))!;
        Assert.Equal(new GroupResponse("Friends", 3, MemberRole.Owner), group.Group);
        Assert.Null(group.Partner);
        Assert.Null(group.PartnerPresence);
        Assert.Null(group.PartnerReceipt);
        Assert.Equivalent(
            group,
            await sara.Http.GetFromJsonAsync<ConversationResponse>(response.Headers.Location, Token),
            strict: true);

        // Unlike an empty direct conversation, a new group is not a secret.
        Assert.Equivalent(group, Assert.Single((await ListAsync(sara)).Items), strict: true);
        var forOmar = Assert.Single((await ListAsync(omar)).Items);
        Assert.Equal(new GroupResponse("Friends", 3, MemberRole.Member), forOmar.Group);

        await SendAsync(omar, group.Id, "Hello");
        var forMona = Assert.Single((await ListAsync(mona)).Items);
        Assert.Equal(("Hello", omarId, 1), (forMona.LastMessage!.Body, forMona.LastMessage.SenderId, forMona.UnreadCount));
    }

    [Fact]
    public async Task Members_are_told_at_once()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        await using var omarDevice = await LiveConnection.OpenAsync(factory, omar);

        using var response = await TryCreateAsync(sara, "Friends", await GetIdAsync(omar));

        var group = (await response.Content.ReadFromJsonAsync<ConversationResponse>(Token))!;
        Assert.Equal(new ConversationAddedEvent(group.Id), await omarDevice.NextAddedAsync());
        await SendAsync(sara, group.Id, "Hello");
        Assert.Equal("Hello", (await omarDevice.NextMessageAsync()).Body);
    }

    [Fact]
    public async Task Same_people_can_have_several_groups_and_a_direct_conversation()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var omarId = await GetIdAsync(omar);

        using var first = await TryCreateAsync(sara, "Friends", omarId);
        using var second = await TryCreateAsync(sara, "Friends", omarId);
        var direct = await OpenAsync(sara, omarId);

        Assert.Equal(2, (await ListAsync(sara)).Items.Select(item => item.Id).Distinct().Count());
        Assert.Null(direct.Group);
        Assert.Equal(omarId, direct.Partner!.Id);
    }

    [Fact]
    public async Task Strangers_cannot_read_or_write()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var stranger = await SignedInClient.CreateAsync(factory);
        using var response = await TryCreateAsync(sara, "Friends", await GetIdAsync(omar));
        var group = (await response.Content.ReadFromJsonAsync<ConversationResponse>(Token))!;

        using var read = await stranger.Http.GetAsync($"/api/conversations/{group.Id}", Token);
        using var write = await TrySendAsync(stranger, group.Id, "Hello");

        Assert.Equal((HttpStatusCode.NotFound, HttpStatusCode.NotFound), (read.StatusCode, write.StatusCode));
    }

    [Fact]
    public async Task Group_needs_other_people_who_exist()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);

        using var alone = await TryCreateAsync(sara, "Friends", await GetIdAsync(sara));
        using var unknown = await TryCreateAsync(sara, "Friends", await GetIdAsync(omar), Guid.NewGuid());

        await ProblemAssert.HasCodeAsync(alone, HttpStatusCode.BadRequest, "groups.needs_members");
        await ProblemAssert.HasCodeAsync(unknown, HttpStatusCode.NotFound, "users.not_found");
        Assert.Empty((await ListAsync(omar)).Items);
    }

    [Theory]
    [InlineData("   ", 1)]
    [InlineData(null, 1)]
    [InlineData("Friends", 0)]
    [InlineData("Friends", 100)]
    [InlineData("Friends", null)]
    public async Task Invalid_request_is_rejected(string? name, int? members)
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        var memberIds = members is null ? null : Enumerable.Range(0, members.Value).Select(_ => Guid.NewGuid());

        using var response = await sara.Http.PostAsJsonAsync("/api/groups", new { name, memberIds }, Token);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    private static Task<HttpResponseMessage> TryCreateAsync(
        SignedInClient client,
        string name,
        params Guid[] memberIds) =>
        client.Http.PostAsJsonAsync("/api/groups", new CreateGroupRequest(name, memberIds), Token);
}
