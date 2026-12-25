using RealTimeChat.Domain.Common;

namespace RealTimeChat.Application.Authentication;

public static class AuthErrors
{
    public static readonly Error UserNameTaken = Error.Conflict("auth.user_name_taken", "This user name is already taken.");

    public static readonly Error EmailTaken = Error.Conflict("auth.email_taken", "This email is already registered.");

    public static readonly Error InvalidCredentials =
        Error.Unauthorized("auth.invalid_credentials", "The login or password is incorrect.");

    public static readonly Error LockedOut =
        Error.Forbidden("auth.locked_out", "Too many failed attempts. Try again in a few minutes.");
}
