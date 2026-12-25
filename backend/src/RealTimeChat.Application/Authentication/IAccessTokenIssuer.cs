namespace RealTimeChat.Application.Authentication;

public interface IAccessTokenIssuer
{
    AccessToken Issue(Guid userId, Guid sessionId, string userName, IEnumerable<string> roles);
}

public sealed record AccessToken(string Value, DateTimeOffset ExpiresAt);
