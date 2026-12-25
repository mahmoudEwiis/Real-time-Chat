namespace RealTimeChat.Application.Users;

/// <summary>The signed-in user's own account, including private fields.</summary>
public sealed record UserResponse(Guid Id, string UserName, string DisplayName, string Email, string? Bio, string? AvatarUrl);

/// <summary>What everyone else can see about a user.</summary>
public sealed record UserProfileResponse(Guid Id, string UserName, string DisplayName, string? Bio, string? AvatarUrl);
