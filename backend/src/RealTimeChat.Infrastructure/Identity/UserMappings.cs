using RealTimeChat.Application.Users;

namespace RealTimeChat.Infrastructure.Identity;

internal static class UserMappings
{
    public static UserResponse ToResponse(this ApplicationUser user) =>
        new(user.Id, user.UserName!, user.DisplayName, user.Email!, user.Bio);
}
