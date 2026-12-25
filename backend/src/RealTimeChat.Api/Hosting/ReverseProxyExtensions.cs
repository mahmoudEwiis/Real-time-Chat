using Microsoft.AspNetCore.HttpOverrides;

namespace RealTimeChat.Api.Hosting;

internal static class ReverseProxyExtensions
{
    /// <summary>
    /// The header in which the host's proxy passes on the address of the client. Without it, all
    /// clients behind the proxy would share the rate limits per address.
    /// </summary>
    private const string HeaderSetting = "ReverseProxy:ClientAddressHeader";

    /// <summary>
    /// Only set the header when every request comes through a proxy that overwrites it. Clients
    /// could otherwise send it themselves, and avoid the limits.
    /// </summary>
    public static void UseClientAddressFromProxy(this WebApplication app)
    {
        if (app.Configuration[HeaderSetting] is not { Length: > 0 } header)
        {
            return;
        }

        var options = new ForwardedHeadersOptions
        {
            ForwardedHeaders = ForwardedHeaders.XForwardedFor,
            ForwardedForHeaderName = header,
            // Only the last address was added by the proxy itself.
            ForwardLimit = 1,
        };
        // Hosts do not publish fixed addresses for their proxies.
        options.KnownIPNetworks.Clear();
        options.KnownProxies.Clear();

        app.UseForwardedHeaders(options);
    }
}
