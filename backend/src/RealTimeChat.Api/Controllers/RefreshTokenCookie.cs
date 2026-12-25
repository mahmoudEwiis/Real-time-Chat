using RealTimeChat.Application.Authentication;

namespace RealTimeChat.Api.Controllers;

/// <summary>Keeps the refresh token out of reach of scripts and of every endpoint that does not need it.</summary>
internal static class RefreshTokenCookie
{
    public const string Name = "refresh_token";

    public static string? Read(HttpRequest request) => request.Cookies[Name];

    public static void Write(HttpResponse response, AuthTokens tokens) =>
        response.Cookies.Append(Name, tokens.RefreshToken, CreateOptions(tokens.RefreshTokenExpiresAt));

    public static void Delete(HttpResponse response) => response.Cookies.Delete(Name, CreateOptions(expires: null));

    private static CookieOptions CreateOptions(DateTimeOffset? expires) => new()
    {
        HttpOnly = true,
        Secure = true,
        SameSite = SameSiteMode.Strict,
        Path = "/api/auth",
        Expires = expires,
        IsEssential = true,
    };
}
