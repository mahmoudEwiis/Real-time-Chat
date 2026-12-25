using RealTimeChat.Application.Users;

namespace RealTimeChat.Application.Authentication;

public sealed record LoginResponse(string AccessToken, DateTimeOffset ExpiresAt, UserResponse User);

/// <summary>A response for the client together with the refresh token, which must only travel in a cookie.</summary>
public sealed record AuthTokens(LoginResponse Response, string RefreshToken, DateTimeOffset RefreshTokenExpiresAt);
