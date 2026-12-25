using RealTimeChat.Domain.Common;

namespace RealTimeChat.Application.Users;

public static class UserErrors
{
    public static readonly Error NotFound = Error.NotFound("users.not_found", "The user does not exist.");
}
