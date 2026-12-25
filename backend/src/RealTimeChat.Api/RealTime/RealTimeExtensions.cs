using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.SignalR;
using RealTimeChat.Api.Authentication;
using RealTimeChat.Application.Conversations;

namespace RealTimeChat.Api.RealTime;

internal static class RealTimeExtensions
{
    public static IServiceCollection AddRealTime(this IServiceCollection services)
    {
        services.AddSignalR();
        services.AddSingleton<IUserIdProvider, UserIdProvider>();
        services.AddSingleton<IChatNotifier, SignalRChatNotifier>();

        services.Configure<JwtBearerOptions>(
            JwtBearerDefaults.AuthenticationScheme,
            options => options.Events = new JwtBearerEvents { OnMessageReceived = ReadTokenFromQuery });

        return services;
    }

    public static void MapRealTime(this IEndpointRouteBuilder endpoints) =>
        endpoints.MapHub<ChatHub>(ChatHub.Path, options =>
            // Clients reconnect with a new token. Otherwise a connection would outlive an ended session.
            options.CloseOnAuthenticationExpiration = true);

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

    private sealed class UserIdProvider : IUserIdProvider
    {
        public string? GetUserId(HubConnectionContext connection) => connection.User.GetUserId().ToString();
    }
}
