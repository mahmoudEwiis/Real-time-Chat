using System.Globalization;
using System.Net;
using System.Net.Sockets;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Options;
using RealTimeChat.Api.Authentication;

namespace RealTimeChat.Api.RateLimiting;

internal static class RateLimitingExtensions
{
    public const string CredentialsPolicy = "credentials";
    public const string SessionPolicy = "session";
    public const string MessagesPolicy = "messages";
    public const string SearchPolicy = "search";
    public const string ConversationChangesPolicy = "conversation-changes";
    public const string AttachmentsPolicy = "attachments";
    public const string UploadsPolicy = "uploads";
    public const string ReportsPolicy = "reports";
    public const string ConnectionsPolicy = "connections";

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
            // Requests without a valid token are either rejected later, or have a limit per address.
            limiter.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(context =>
                context.User.Identity?.IsAuthenticated == true
                    ? PerUser(context, options => options.RequestsPerMinute)
                    : RateLimitPartition.GetNoLimiter(string.Empty));
            limiter.AddPolicy(CredentialsPolicy, context => PerAddress(context, options => options.CredentialsPerMinute));
            limiter.AddPolicy(SessionPolicy, context => PerAddress(context, options => options.SessionPerMinute));
            limiter.AddPolicy(MessagesPolicy, context => PerUser(context, options => options.MessagesPerMinute));
            limiter.AddPolicy(SearchPolicy, context => PerUser(context, options => options.SearchesPerMinute));
            limiter.AddPolicy(
                ConversationChangesPolicy, context => PerUser(context, options => options.ConversationChangesPerMinute));
            limiter.AddPolicy(AttachmentsPolicy, context => PerUser(context, options => options.AttachmentsPerMinute));
            limiter.AddPolicy(UploadsPolicy, context => PerUser(context, options => options.UploadsPerMinute));
            limiter.AddPolicy(ReportsPolicy, context => PerUser(context, options => options.ReportsPerMinute));
            limiter.AddPolicy(ConnectionsPolicy, LimitConnections);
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

    private static RateLimitPartition<string> PerAddress(HttpContext context, Func<RateLimitOptions, int> getLimit) =>
        CreatePartition(context, GetClientKey(context.Connection.RemoteIpAddress), getLimit);

    /// <summary>Policies also run for visitors, who are only rejected afterwards.</summary>
    private static RateLimitPartition<string> PerUser(HttpContext context, Func<RateLimitOptions, int> getLimit) =>
        context.User.Identity?.IsAuthenticated == true
            ? CreatePartition(context, context.User.GetUserId().ToString(), getLimit)
            : PerAddress(context, getLimit);

    /// <summary>The request of a WebSocket lasts as long as the connection, and occupies its place until then.</summary>
    private static RateLimitPartition<string> LimitConnections(HttpContext context)
    {
        // Rejected afterwards. A shared limit would let visitors keep out the users behind the same address.
        if (context.User.Identity?.IsAuthenticated != true)
        {
            return RateLimitPartition.GetNoLimiter(string.Empty);
        }

        var options = context.RequestServices.GetRequiredService<IOptions<RateLimitOptions>>().Value;

        return RateLimitPartition.GetConcurrencyLimiter(
            context.User.GetUserId().ToString(),
            _ => new ConcurrencyLimiterOptions { PermitLimit = options.ConnectionsPerUser });
    }

    private static RateLimitPartition<string> CreatePartition(
        HttpContext context,
        string key,
        Func<RateLimitOptions, int> getLimit)
    {
        var options = context.RequestServices.GetRequiredService<IOptions<RateLimitOptions>>().Value;

        return RateLimitPartition.GetSlidingWindowLimiter(
            key,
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
