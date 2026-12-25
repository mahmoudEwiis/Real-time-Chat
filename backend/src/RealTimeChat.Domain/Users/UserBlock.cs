namespace RealTimeChat.Domain.Users;

/// <summary>
/// One person does not want to hear from another. It ends the contact between the two in both
/// directions, but only the one who blocked can take it back.
/// </summary>
public sealed class UserBlock
{
    private UserBlock()
    {
    }

    public Guid BlockerId { get; private set; }

    public Guid BlockedId { get; private set; }

    public DateTimeOffset BlockedAt { get; private set; }
}
