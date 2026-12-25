namespace RealTimeChat.Application.Users;

/// <summary>The signed-in user's own account.</summary>
public sealed record UserResponse(Guid Id, string UserName, string DisplayName, string Email, string? Bio);
