using System.Threading.RateLimiting;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Extensions.Options;
using RealTimeChat.Api.Authentication;
using RealTimeChat.Api.RateLimiting;

namespace RealTimeChat.Api.RealTime;

/// <summary>
/// Limits what a user sends over live connections, which the limits for requests do not see. The
/// application stays far below the limit, so whoever reaches it loses the connection.
/// </summary>
internal sealed class CallLimitFilter(IOptions<RateLimitOptions> options) : IHubFilter, IDisposable
{
    private readonly PartitionedRateLimiter<Guid> _limiter = PartitionedRateLimiter.Create<Guid, Guid>(userId =>
        RateLimitPartition.GetSlidingWindowLimiter(
            userId,
            _ => new SlidingWindowRateLimiterOptions
            {
                PermitLimit = options.Value.HubCallsPerMinute,
                Window = TimeSpan.FromMinutes(1),
                SegmentsPerWindow = 6,
            }));

    public async ValueTask<object?> InvokeMethodAsync(
        HubInvocationContext invocationContext,
        Func<HubInvocationContext, ValueTask<object?>> next)
    {
        using var lease = _limiter.AttemptAcquire(invocationContext.Context.User!.GetUserId());
        if (lease.IsAcquired)
        {
            return await next(invocationContext);
        }

        invocationContext.Context.Abort();
        throw new HubException("Too many calls.");
    }

    public void Dispose() => _limiter.Dispose();
}
