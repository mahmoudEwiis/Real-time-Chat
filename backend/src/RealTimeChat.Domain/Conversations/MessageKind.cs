namespace RealTimeChat.Domain.Conversations;

/// <summary>
/// What a message is. All but the first are written by the system when a member changes the group.
/// Clients put them into words, because every reader has their own language.
/// </summary>
public enum MessageKind
{
    Text,
    GroupCreated,
    GroupRenamed,
    MembersAdded,
    MemberRemoved,
    MemberLeft,
    AdminAdded,
    AdminRemoved,
    OwnerChanged,
}
