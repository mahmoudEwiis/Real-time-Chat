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
