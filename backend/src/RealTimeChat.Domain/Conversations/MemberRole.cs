namespace RealTimeChat.Domain.Conversations;

/// <summary>What a member may do in a group. Everybody in a direct conversation is a plain member.</summary>
/// <remarks>From the lowest to the highest, because roles are compared.</remarks>
public enum MemberRole
{
    Member,
    Admin,
    Owner,
}
