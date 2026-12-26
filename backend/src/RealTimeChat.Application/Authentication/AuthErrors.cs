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

    public static readonly Error Suspended =
        Error.Forbidden("auth.suspended", "An administrator has suspended this account.");

    public static readonly Error InvalidRefreshToken =
        Error.Unauthorized("auth.invalid_refresh_token", "The session has ended. Sign in again.");

    /// <summary>Another request is refreshing the same session, so the client should retry with the new cookie.</summary>
    public static readonly Error RefreshInProgress =
        Error.Conflict("auth.refresh_in_progress", "The session was just refreshed. Try again.");

    public static readonly Error SessionNotFound =
        Error.NotFound("auth.session_not_found", "The session does not exist or has ended.");
}
