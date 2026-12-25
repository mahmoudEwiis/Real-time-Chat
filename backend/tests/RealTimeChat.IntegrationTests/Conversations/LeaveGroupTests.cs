using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using RealTimeChat.Application.Conversations;
using RealTimeChat.Domain.Conversations;
using RealTimeChat.Infrastructure.Persistence;
using RealTimeChat.IntegrationTests.Auth;
using RealTimeChat.IntegrationTests.RealTime;
using RealTimeChat.IntegrationTests.Support;
using static RealTimeChat.IntegrationTests.Conversations.ChatRequests;

namespace RealTimeChat.IntegrationTests.Conversations;

public class LeaveGroupTests(DatabaseApiFactory factory)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Member_leaves_and_everybody_is_told()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var group = await CreateGroupAsync(sara, "Friends", omar);
        await using var saraDevice = await LiveConnection.OpenAsync(factory, sara);
        await using var omarDevice = await LiveConnection.OpenAsync(factory, omar);

        using var left = await TryLeaveAsync(omar, group.Id);

        Assert.Equal(HttpStatusCode.NoContent, left.StatusCode);
        Assert.Equal(new ConversationRemovedEvent(group.Id), await omarDevice.NextRemovedAsync());
        Assert.Equal(new ConversationChangedEvent(group.Id), await saraDevice.NextChangeAsync());
        Assert.Empty((await ListAsync(omar)).Items);
        Assert.Equal(1, Assert.Single((await ListAsync(sara)).Items).Group!.MemberCount);

        using var again = await TryLeaveAsync(omar, group.Id);
        await ProblemAssert.HasCodeAsync(again, HttpStatusCode.NotFound, "conversations.not_found");
    }

    [Fact]
    public async Task Owner_leaves_after_making_someone_else_the_owner()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var group = await CreateGroupAsync(sara, "Friends", omar);
        var (saraId, omarId) = (await GetIdAsync(sara), await GetIdAsync(omar));

        using var tooEarly = await TryLeaveAsync(sara, group.Id);
        await ProblemAssert.HasCodeAsync(tooEarly, HttpStatusCode.Conflict, "groups.owner_cannot_leave");

        await using var omarDevice = await LiveConnection.OpenAsync(factory, omar);
        using var transferred = await TryTransferAsync(sara, group.Id, omarId);
        Assert.Equal(HttpStatusCode.NoContent, transferred.StatusCode);
        Assert.Equal(new ConversationChangedEvent(group.Id), await omarDevice.NextChangeAsync());
        Assert.Equal(
            [(omarId, MemberRole.Owner), (saraId, MemberRole.Admin)],
            (await ListMembersAsync(sara, group.Id)).Select(member => (member.User.Id, member.Role)));

        using var left = await TryLeaveAsync(sara, group.Id);
        Assert.Equal(HttpStatusCode.NoContent, left.StatusCode);
        Assert.Equal(omarId, Assert.Single(await ListMembersAsync(omar, group.Id)).User.Id);
    }

    [Fact]
    public async Task Group_is_deleted_when_the_last_member_leaves()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var group = await CreateGroupAsync(sara, "Friends", omar);
        var other = await CreateGroupAsync(sara, "Family", omar);
        await SendAsync(sara, group.Id, "Hello");
        await SendAsync(sara, other.Id, "Hello");

        using var omarLeft = await TryLeaveAsync(omar, group.Id);
        using var saraLeft = await TryLeaveAsync(sara, group.Id);

        Assert.Equal((HttpStatusCode.NoContent, HttpStatusCode.NoContent), (omarLeft.StatusCode, saraLeft.StatusCode));
        Assert.Equal(other.Id, Assert.Single((await ListAsync(sara)).Items).Id);
        await using var scope = factory.Services.CreateAsyncScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        Assert.False(await dbContext.Conversations.AnyAsync(item => item.Id == group.Id, Token));
        Assert.False(await dbContext.Messages.AnyAsync(message => message.ConversationId == group.Id, Token));
        Assert.True(await dbContext.Messages.AnyAsync(message => message.ConversationId == other.Id, Token));
    }

    [Fact]
    public async Task Only_the_owner_transfers_and_only_to_a_member()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var stranger = await SignedInClient.CreateAsync(factory);
        var group = await CreateGroupAsync(sara, "Friends", omar);
        var (saraId, omarId, strangerId) =
            (await GetIdAsync(sara), await GetIdAsync(omar), await GetIdAsync(stranger));
        using var promoted = await TryChangeRoleAsync(sara, group.Id, omarId, "admin");

        using var byAdmin = await TryTransferAsync(omar, group.Id, omarId);
        using var byStranger = await TryTransferAsync(stranger, group.Id, strangerId);
        using var toStranger = await TryTransferAsync(sara, group.Id, strangerId);
        using var toNobody = await TryTransferAsync(sara, group.Id, Guid.Empty);
        using var toSelf = await TryTransferAsync(sara, group.Id, saraId);

        await ProblemAssert.HasCodeAsync(byAdmin, HttpStatusCode.Forbidden, "groups.not_allowed");
        await ProblemAssert.HasCodeAsync(byStranger, HttpStatusCode.NotFound, "conversations.not_found");
        await ProblemAssert.HasCodeAsync(toStranger, HttpStatusCode.NotFound, "groups.member_not_found");
        Assert.Equal(HttpStatusCode.BadRequest, toNobody.StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, toSelf.StatusCode);
        Assert.Equal(saraId, (await ListMembersAsync(sara, group.Id))[0].User.Id);
    }

    [Fact]
    public async Task Direct_conversation_cannot_be_left()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var direct = await OpenAsync(sara, omar);

        using var response = await TryLeaveAsync(sara, direct.Id);

        await ProblemAssert.HasCodeAsync(response, HttpStatusCode.NotFound, "conversations.not_found");
    }

    [Fact]
    public async Task Group_keeps_one_owner_when_everything_happens_at_once()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var mona = await SignedInClient.CreateAsync(factory);
        var group = await CreateGroupAsync(sara, "Friends", omar, mona);
        var (omarId, monaId) = (await GetIdAsync(omar), await GetIdAsync(mona));

        var responses = await Task.WhenAll(
            TryTransferAsync(sara, group.Id, omarId),
            TryTransferAsync(sara, group.Id, monaId),
            TryLeaveAsync(omar, group.Id),
            TryLeaveAsync(sara, group.Id));

        Assert.All(responses, response => Assert.True((int)response.StatusCode < 500));
        // Mona never leaves, so the group still exists.
        Assert.Single(await ListMembersAsync(mona, group.Id), member => member.Role is MemberRole.Owner);
    }

    private static Task<HttpResponseMessage> TryLeaveAsync(SignedInClient client, Guid groupId) =>
        client.Http.PostAsync($"/api/groups/{groupId}/leave", content: null, Token);

    private static Task<HttpResponseMessage> TryTransferAsync(SignedInClient client, Guid groupId, Guid userId) =>
        client.Http.PutAsJsonAsync($"/api/groups/{groupId}/owner", new TransferOwnershipRequest(userId), Token);
}
