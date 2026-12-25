using System.Globalization;
using System.Net;
using System.Net.Sockets;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Options;

namespace RealTimeChat.Api.RateLimiting;

internal static class RateLimitingExtensions
{
    public const string CredentialsPolicy = "credentials";
    public const string SessionPolicy = "session";

    public static IServiceCollection AddApiRateLimiting(this IServiceCollection services)
    {
        services.AddOptions<RateLimitOptions>()
            .BindConfiguration(RateLimitOptions.SectionName)
            .ValidateDataAnnotations()
            .ValidateOnStart();

        return services.AddRateLimiter(limiter =>
        {
            limiter.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            limiter.OnRejected = WriteProblemAsync;
            limiter.AddPolicy(CredentialsPolicy, context => PerAddress(context, options => options.CredentialsPerMinute));
            limiter.AddPolicy(SessionPolicy, context => PerAddress(context, options => options.SessionPerMinute));
        });
    }

    /// <summary>Returns the part of an address that identifies one client.</summary>
    internal static string GetClientKey(IPAddress? address)
    {
        if (address is null)
        {
            return "unknown";
        }

        if (address.IsIPv4MappedToIPv6)
        {
            address = address.MapToIPv4();
        }

        // One IPv6 customer usually controls a whole /64, so single addresses would be trivial to rotate.
        return address.AddressFamily == AddressFamily.InterNetworkV6
            ? Convert.ToHexString(address.GetAddressBytes().AsSpan(0, 8))
            : address.ToString();
    }

    private static RateLimitPartition<string> PerAddress(HttpContext context, Func<RateLimitOptions, int> getLimit)
    {
        var options = context.RequestServices.GetRequiredService<IOptions<RateLimitOptions>>().Value;

        return RateLimitPartition.GetSlidingWindowLimiter(
            GetClientKey(context.Connection.RemoteIpAddress),
            _ => new SlidingWindowRateLimiterOptions
            {
                PermitLimit = getLimit(options),
                Window = TimeSpan.FromMinutes(1),
                SegmentsPerWindow = 6,
            });
    }

    private static async ValueTask WriteProblemAsync(OnRejectedContext context, CancellationToken cancellationToken)
    {
        var httpContext = context.HttpContext;
        var retryAfter = context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var delay)
            ? delay
            : TimeSpan.FromMinutes(1);
        httpContext.Response.Headers.RetryAfter =
            Math.Ceiling(retryAfter.TotalSeconds).ToString(CultureInfo.InvariantCulture);

        var problem = new ProblemDetailsContext { HttpContext = httpContext };
        problem.ProblemDetails.Status = StatusCodes.Status429TooManyRequests;
        problem.ProblemDetails.Detail = "Too many requests. Try again later.";
        problem.ProblemDetails.Extensions["code"] = "rate_limited";
        await httpContext.RequestServices.GetRequiredService<IProblemDetailsService>().TryWriteAsync(problem);
    }
}
