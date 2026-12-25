using RealTimeChat.Domain.Conversations;

namespace RealTimeChat.UnitTests.Domain;

public class ConversationTests
{
    private static readonly DateTimeOffset Now = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);

    private readonly Guid _sara = Guid.NewGuid();
    private readonly Guid _omar = Guid.NewGuid();

    [Fact]
    public void Direct_conversation_has_both_people_as_members()
    {
        var conversation = Conversation.StartDirect(_sara, _omar, Now);

        Assert.Equal([_sara, _omar], conversation.Members.Select(member => member.UserId));
        Assert.All(conversation.Members, member =>
        {
            Assert.Equal(conversation.Id, member.ConversationId);
            Assert.Equal(Now, member.JoinedAt);
        });
        Assert.Equal(Now, conversation.CreatedAt);
        Assert.Equal(Now, conversation.LastActivityAt);
        Assert.Equal(0, conversation.LastMessageNumber);
    }

    [Fact]
    public void Group_belongs_to_its_creator()
    {
        var group = Conversation.StartGroup("Friends", _sara, [_omar], Now);

        Assert.Equal(
            [(_sara, MemberRole.Owner), (_omar, MemberRole.Member)],
            group.Members.Select(member => (member.UserId, member.Role)));
        Assert.Equal("Friends", group.Name);
        Assert.Null(group.DirectKey);
    }

    [Fact]
    public void Group_has_a_limited_size() =>
        Assert.Throws<ArgumentException>(() => Conversation.StartGroup(
            "Friends", _sara, [.. Enumerable.Range(0, Conversation.GroupMaxMembers).Select(_ => Guid.NewGuid())], Now));

    [Theory]
    [InlineData(true, 0)]
    [InlineData(false, 1)]
    public void New_members_have_nothing_to_catch_up_on(bool shareHistory, long hiddenUpTo)
    {
        var group = Conversation.StartGroup("Friends", _sara, [], Now);
        group.Post(_sara, Guid.NewGuid(), "Hello", Now);

        group.AddMembers([_omar], shareHistory, Now.AddDays(1));

        var omar = group.Members.Single(member => member.UserId == _omar);
        Assert.Equal((MemberRole.Member, 1, 1), (omar.Role, omar.DeliveredNumber, omar.ReadNumber));
        Assert.Equal(hiddenUpTo, omar.HiddenUpToNumber);
        Assert.Equal(Now.AddDays(1), omar.JoinedAt);
    }

    [Fact]
    public void People_can_only_be_removed_by_a_higher_role()
    {
        var group = Conversation.StartGroup("Friends", _sara, [_omar, Guid.NewGuid(), Guid.NewGuid()], Now);
        var (owner, admin, otherAdmin, member) = (
            group.Members.ElementAt(0), group.Members.ElementAt(1), group.Members.ElementAt(2), group.Members.ElementAt(3));
        admin.ChangeRole(MemberRole.Admin);
        otherAdmin.ChangeRole(MemberRole.Admin);

        Assert.True(owner.CanRemove(admin) && owner.CanRemove(member) && admin.CanRemove(member));
        Assert.False(admin.CanRemove(owner) || admin.CanRemove(otherAdmin) || admin.CanRemove(admin));
        Assert.False(member.CanRemove(member) || owner.CanRemove(owner));
        Assert.Throws<InvalidOperationException>(() => group.RemoveMember(owner));
    }

    [Fact]
    public void Ownership_moves_to_one_other_member()
    {
        var group = Conversation.StartGroup("Friends", _sara, [_omar], Now);
        var (sara, omar) = (group.Members.First(), group.Members.Last());

        sara.HandOwnershipTo(omar);

        Assert.Equal((MemberRole.Admin, MemberRole.Owner), (sara.Role, omar.Role));
        Assert.Throws<InvalidOperationException>(() => sara.HandOwnershipTo(omar));
        Assert.Throws<InvalidOperationException>(() => omar.HandOwnershipTo(omar));
        var stranger = Conversation.StartGroup("Family", _sara, [], Now).Members.First();
        Assert.Throws<InvalidOperationException>(() => omar.HandOwnershipTo(stranger));
    }

    [Fact]
    public void Changes_to_a_group_take_the_next_number()
    {
        var group = Conversation.StartGroup("Friends", _sara, [_omar], Now);
        group.Post(_sara, Guid.NewGuid(), "Hello", Now);
        group.Rename("Family");

        var renamed = group.Announce(MessageKind.GroupRenamed, _sara, [], Now.AddDays(1));
        var removed = group.Announce(MessageKind.MemberRemoved, _sara, [_omar], Now.AddDays(2));

        Assert.Equal((2, "Family"), (renamed.Number, renamed.Body));
        Assert.Equal((3, string.Empty), (removed.Number, removed.Body));
        Assert.Equal([_omar], removed.AffectedUserIds);
        Assert.Equal((3, Now.AddDays(2)), (group.LastMessageNumber, group.LastActivityAt));
    }

    [Fact]
    public void Only_changes_to_groups_are_announced()
    {
        var direct = Conversation.StartDirect(_sara, _omar, Now);
        var group = Conversation.StartGroup("Friends", _sara, [_omar], Now);

        Assert.Throws<InvalidOperationException>(() => direct.Announce(MessageKind.MemberLeft, _sara, [], Now));
        Assert.Throws<InvalidOperationException>(() => group.Announce(MessageKind.Text, _sara, [], Now));
    }

    [Fact]
    public void Direct_key_does_not_depend_on_who_starts()
    {
        var bySara = Conversation.StartDirect(_sara, _omar, Now);
        var byOmar = Conversation.StartDirect(_omar, _sara, Now);

        Assert.Equal(bySara.DirectKey, byOmar.DirectKey);
        Assert.NotEqual(bySara.Id, byOmar.Id);
    }

    [Fact]
    public void Direct_key_differs_for_other_people() =>
        Assert.NotEqual(
            Conversation.CreateDirectKey(_sara, _omar),
            Conversation.CreateDirectKey(_sara, Guid.NewGuid()));

    [Fact]
    public void Nobody_can_start_a_direct_conversation_with_themselves() =>
        Assert.Throws<ArgumentException>(() => Conversation.StartDirect(_sara, _sara, Now));
}
