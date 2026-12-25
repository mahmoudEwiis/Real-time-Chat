using RealTimeChat.Domain.Conversations;

namespace RealTimeChat.UnitTests.Domain;

public class ConversationMemberTests
{
    private readonly ConversationMember _member = Conversation
        .StartDirect(Guid.NewGuid(), Guid.NewGuid(), new DateTimeOffset(2030, 1, 1, 0, 0, 0, TimeSpan.Zero))
        .Members.First();

    [Theory]
    [InlineData(4, 2, 4, 2)]
    // Whatever was read was also delivered.
    [InlineData(0, 3, 3, 3)]
    // Messages that do not exist yet cannot be received.
    [InlineData(99, 99, 5, 5)]
    public void Receipt_moves_forward(long delivered, long read, long expectedDelivered, long expectedRead)
    {
        Assert.True(_member.Acknowledge(delivered, read, lastMessageNumber: 5));

        Assert.Equal((expectedDelivered, expectedRead), (_member.DeliveredNumber, _member.ReadNumber));
    }

    [Theory]
    [InlineData(MemberRole.Member, false)]
    [InlineData(MemberRole.Admin, true)]
    public void Admins_manage_the_group_but_not_the_roles(MemberRole role, bool canManage)
    {
        _member.ChangeRole(role);

        Assert.Equal((canManage, false), (_member.CanManageGroup, _member.CanChangeRoles));
    }

    [Fact]
    public void Owner_manages_everything_and_keeps_the_role()
    {
        var owner = Conversation.StartGroup("Friends", Guid.NewGuid(), [Guid.NewGuid()], DateTimeOffset.UnixEpoch)
            .Members.First();

        Assert.True(owner.CanManageGroup && owner.CanChangeRoles);
        Assert.Throws<InvalidOperationException>(() => owner.ChangeRole(MemberRole.Member));
        Assert.Throws<InvalidOperationException>(() => _member.ChangeRole(MemberRole.Owner));
    }

    [Fact]
    public void Receipt_never_moves_back()
    {
        _member.Acknowledge(deliveredNumber: 4, readNumber: 3, lastMessageNumber: 5);

        Assert.False(_member.Acknowledge(deliveredNumber: 2, readNumber: 1, lastMessageNumber: 5));

        Assert.Equal((4, 3), (_member.DeliveredNumber, _member.ReadNumber));
    }
}
