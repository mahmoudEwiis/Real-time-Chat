using RealTimeChat.Domain.Common;

namespace RealTimeChat.Application.Users;

public static class UserErrors
{
    public static readonly Error NotFound = Error.NotFound("users.not_found", "The user does not exist.");

    public static readonly Error CannotBlockSelf =
        Error.Validation("users.cannot_block_self", "You cannot block yourself.");

    public static readonly Error InvalidAvatar =
        Error.Validation("users.invalid_avatar", "Upload a JPEG, PNG or WebP image of up to 5 MB.");
}
