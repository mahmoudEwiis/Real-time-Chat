namespace RealTimeChat.Application.Presence;

/// <summary>Knows who is connected. Every connect has to be followed by one disconnect.</summary>
public interface IPresenceTracker
{
    void Connect(Guid userId);

    void Disconnect(Guid userId);

    bool IsOnline(Guid userId);
}
