using RealTimeChat.Application.Users;

namespace RealTimeChat.Application.Authentication;

/// <summary>
/// Whether the user is an administrator only tells the application what to show. The API decides
/// by the access token, which was issued with the same roles.
/// </summary>
public sealed record LoginResponse(
    string AccessToken,
    DateTimeOffset ExpiresAt,
    bool IsAdministrator,
    UserResponse User);

/// <summary>A response for the client together with the refresh token, which must only travel in a cookie.</summary>
public sealed record AuthTokens(LoginResponse Response, string RefreshToken, DateTimeOffset RefreshTokenExpiresAt);
