using System.Linq.Expressions;
using RealTimeChat.Application.Users;

namespace RealTimeChat.Infrastructure.Identity;

internal static class UserMappings
{
    /// <summary>An expression, so queries load only the public columns.</summary>
    public static readonly Expression<Func<ApplicationUser, UserProfileResponse>> ToProfile =
        user => new UserProfileResponse(user.Id, user.UserName!, user.DisplayName, user.Bio, GetAvatarUrl(user.AvatarId));

    public static UserResponse ToResponse(this ApplicationUser user) =>
        new(user.Id, user.UserName!, user.DisplayName, user.Email!, user.Bio, GetAvatarUrl(user.AvatarId));

    private static string? GetAvatarUrl(Guid? avatarId) => avatarId is null ? null : $"/api/avatars/{avatarId}";
}
