using RealTimeChat.Application.Users;

namespace RealTimeChat.Application.Authentication;

public sealed record LoginResponse(string AccessToken, DateTimeOffset ExpiresAt, UserResponse User);
