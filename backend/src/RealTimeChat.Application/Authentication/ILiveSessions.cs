namespace RealTimeChat.Application.Authentication;

/// <summary>The live connections of signed-in devices.</summary>
public interface ILiveSessions
{
    /// <summary>Closes the connections of sessions that have ended.</summary>
    void Close(IReadOnlyCollection<Guid> sessionIds);
}
