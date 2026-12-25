using Microsoft.AspNetCore.Authentication.JwtBearer;
using RealTimeChat.Api.RealTime;
using RealTimeChat.Application.Authentication;

namespace RealTimeChat.Api.Authentication;

internal static class AccessTokenEvents
{
    public static IServiceCollection AddAccessTokenEvents(this IServiceCollection services) =>
        services.Configure<JwtBearerOptions>(
            JwtBearerDefaults.AuthenticationScheme,
            options => options.Events = new JwtBearerEvents
            {
                OnMessageReceived = ReadTokenFromQuery,
                OnTokenValidated = CheckSessionAsync,
            });

    // Browsers cannot add headers to WebSockets. Tokens in addresses end up in logs and browser
    // histories more easily, so no other endpoint accepts them there.
    private static Task ReadTokenFromQuery(MessageReceivedContext context)
    {
        if (context.HttpContext.Request.Path.StartsWithSegments(ChatHub.Path, StringComparison.OrdinalIgnoreCase)
            && context.Request.Query["access_token"].ToString() is { Length: > 0 } token)
        {
            context.Token = token;
        }

        return Task.CompletedTask;
    }

    /// <summary>Ends access together with the session, instead of when the token expires.</summary>
    private static async Task CheckSessionAsync(TokenValidatedContext context)
    {
        var user = context.Principal!;
        var sessions = context.HttpContext.RequestServices.GetRequiredService<ISessionService>();
        if (!await sessions.IsActiveAsync(user.GetUserId(), user.GetSessionId(), context.HttpContext.RequestAborted))
        {
            context.Fail("The session has ended.");
            return;
        }

        // Expired tokens are still accepted during the clock skew. A connection that closed earlier would
        // be opened again with the same token, and close at once, until the client is told to renew it.
        context.Properties.ExpiresUtc += context.Options.TokenValidationParameters.ClockSkew;
    }
}
