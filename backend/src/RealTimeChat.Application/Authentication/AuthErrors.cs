using RealTimeChat.Domain.Common;

namespace RealTimeChat.Application.Authentication;

public static class AuthErrors
{
    public static readonly Error UserNameTaken = Error.Conflict("auth.user_name_taken", "This user name is already taken.");

    public static readonly Error EmailTaken = Error.Conflict("auth.email_taken", "This email is already registered.");
}
