using System.Net;
using System.Net.Http.Json;
using RealTimeChat.Application.Conversations;
using RealTimeChat.Domain.Conversations;
using RealTimeChat.IntegrationTests.Auth;
using RealTimeChat.IntegrationTests.RealTime;
using RealTimeChat.IntegrationTests.Support;
using static RealTimeChat.IntegrationTests.Conversations.ChatRequests;

namespace RealTimeChat.IntegrationTests.Conversations;

public class GroupPermissionTests(DatabaseApiFactory factory)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Owner_makes_an_admin_who_can_then_rename_the_group()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var mona = await SignedInClient.CreateAsync(factory);
        var group = await CreateGroupAsync(sara, "Friends", omar, mona);
        var omarId = await GetIdAsync(omar);

        using var tooEarly = await TryRenameAsync(omar, group.Id, "Family");
        await ProblemAssert.HasCodeAsync(tooEarly, HttpStatusCode.Forbidden, "groups.not_allowed");

        using var promoted = await TryChangeRoleAsync(sara, group.Id, omarId, "admin");
        Assert.Equal(HttpStatusCode.NoContent, promoted.StatusCode);
        using var renamed = await TryRenameAsync(omar, group.Id, "  Family ");
        var forOmar = (await renamed.Content.ReadFromJsonAsync<ConversationResponse>(Token))!;
        Assert.Equal(new GroupResponse("Family", 3, MemberRole.Admin), forOmar.Group);
        Assert.Equal(
            [(await GetIdAsync(sara), MemberRole.Owner), (omarId, MemberRole.Admin), (await GetIdAsync(mona), MemberRole.Member)],
            (await ListMembersAsync(mona, group.Id)).Select(member => (member.User.Id, member.Role)));

        using var demoted = await TryChangeRoleAsync(sara, group.Id, omarId, "member");
        using var tooLate = await TryRenameAsync(omar, group.Id, "Friends");
        Assert.Equal(HttpStatusCode.NoContent, demoted.StatusCode);
        await ProblemAssert.HasCodeAsync(tooLate, HttpStatusCode.Forbidden, "groups.not_allowed");
    }

    [Fact]
    public async Task Only_the_owner_changes_roles_except_their_own()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var mona = await SignedInClient.CreateAsync(factory);
        var group = await CreateGroupAsync(sara, "Friends", omar, mona);
        var (saraId, omarId, monaId) = (await GetIdAsync(sara), await GetIdAsync(omar), await GetIdAsync(mona));
        using var promoted = await TryChangeRoleAsync(sara, group.Id, omarId, "admin");

        using var byAdmin = await TryChangeRoleAsync(omar, group.Id, monaId, "admin");
        using var byMember = await TryChangeRoleAsync(mona, group.Id, monaId, "admin");
        using var ofOwner = await TryChangeRoleAsync(sara, group.Id, saraId, "member");
        using var ofStranger = await TryChangeRoleAsync(sara, group.Id, Guid.NewGuid(), "admin");

        await ProblemAssert.HasCodeAsync(byAdmin, HttpStatusCode.Forbidden, "groups.not_allowed");
        await ProblemAssert.HasCodeAsync(byMember, HttpStatusCode.Forbidden, "groups.not_allowed");
        await ProblemAssert.HasCodeAsync(ofOwner, HttpStatusCode.Conflict, "groups.owner_role");
        await ProblemAssert.HasCodeAsync(ofStranger, HttpStatusCode.NotFound, "groups.member_not_found");
    }

    [Theory]
    [InlineData("owner")]
    [InlineData("king")]
    [InlineData(1)]
    [InlineData(null)]
    public async Task Other_roles_cannot_be_given(object? role)
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var group = await CreateGroupAsync(sara, "Friends", omar);

        using var response = await TryChangeRoleAsync(sara, group.Id, await GetIdAsync(omar), role);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Strangers_and_direct_conversations_get_not_found()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var stranger = await SignedInClient.CreateAsync(factory);
        var group = await CreateGroupAsync(sara, "Friends", omar);
        var direct = await OpenAsync(sara, omar);

        foreach (var (client, id) in new[] { (stranger, group.Id), (sara, direct.Id) })
        {
            using var renamed = await TryRenameAsync(client, id, "Family");
            using var listed = await client.Http.GetAsync($"/api/groups/{id}/members", Token);
            using var promoted = await TryChangeRoleAsync(client, id, await GetIdAsync(omar), "admin");

            await ProblemAssert.HasCodeAsync(renamed, HttpStatusCode.NotFound, "conversations.not_found");
            await ProblemAssert.HasCodeAsync(listed, HttpStatusCode.NotFound, "conversations.not_found");
            await ProblemAssert.HasCodeAsync(promoted, HttpStatusCode.NotFound, "conversations.not_found");
        }
    }

    [Fact]
    public async Task Members_are_told_about_changes()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var group = await CreateGroupAsync(sara, "Friends", omar);
        await using var omarDevice = await LiveConnection.OpenAsync(factory, omar);

        using var renamed = await TryRenameAsync(sara, group.Id, "Family");
        Assert.Equal(new ConversationChangedEvent(group.Id), await omarDevice.NextChangeAsync());

        using var promoted = await TryChangeRoleAsync(sara, group.Id, await GetIdAsync(omar), "admin");
        Assert.Equal(new ConversationChangedEvent(group.Id), await omarDevice.NextChangeAsync());
    }

    private static Task<HttpResponseMessage> TryRenameAsync(SignedInClient client, Guid groupId, string name) =>
        client.Http.PutAsJsonAsync($"/api/groups/{groupId}", new UpdateGroupRequest(name), Token);

    private static Task<HttpResponseMessage> TryChangeRoleAsync(
        SignedInClient client,
        Guid groupId,
        Guid memberId,
        object? role) =>
        client.Http.PutAsJsonAsync($"/api/groups/{groupId}/members/{memberId}/role", new { role }, Token);

    private static async Task<IReadOnlyList<GroupMemberResponse>> ListMembersAsync(SignedInClient client, Guid groupId) =>
        (await client.Http.GetFromJsonAsync<IReadOnlyList<GroupMemberResponse>>($"/api/groups/{groupId}/members", Token))!;
}
