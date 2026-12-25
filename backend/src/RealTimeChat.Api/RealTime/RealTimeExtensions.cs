using Microsoft.AspNetCore.SignalR;
using RealTimeChat.Api.Authentication;
using RealTimeChat.Application.Authentication;
using RealTimeChat.Application.Conversations;

namespace RealTimeChat.Api.RealTime;

internal static class RealTimeExtensions
{
    public static IServiceCollection AddRealTime(this IServiceCollection services)
    {
        services.AddSignalR();
        services.AddSingleton<IUserIdProvider, UserIdProvider>();
        services.AddSingleton<IChatNotifier, SignalRChatNotifier>();
        services.AddSingleton<LiveSessions>();
        services.AddSingleton<ILiveSessions>(provider => provider.GetRequiredService<LiveSessions>());

        return services;
    }

    public static void MapRealTime(this IEndpointRouteBuilder endpoints) =>
        endpoints.MapHub<ChatHub>(ChatHub.Path, options =>
            // Clients reconnect with a new token. Otherwise a connection would outlive an ended session.
            options.CloseOnAuthenticationExpiration = true);

    private sealed class UserIdProvider : IUserIdProvider
    {
        public string? GetUserId(HubConnectionContext connection) => connection.User.GetUserId().ToString();
    }
}
