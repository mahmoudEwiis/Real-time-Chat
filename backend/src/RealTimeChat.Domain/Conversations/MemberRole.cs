namespace RealTimeChat.Domain.Conversations;

/// <summary>What a member may do in a group. Everybody in a direct conversation is a plain member.</summary>
public enum MemberRole
{
    Member,
    Admin,
    Owner,
}
