namespace RealTimeChat.Application.Authentication;

public interface IAccessTokenIssuer
{
    AccessToken Issue(Guid userId, string userName, IEnumerable<string> roles);
}

public sealed record AccessToken(string Value, DateTimeOffset ExpiresAt);
