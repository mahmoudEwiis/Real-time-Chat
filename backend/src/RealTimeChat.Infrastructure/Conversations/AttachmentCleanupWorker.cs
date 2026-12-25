using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace RealTimeChat.Infrastructure.Conversations;

/// <summary>Regularly deletes uploads that were never sent.</summary>
internal sealed partial class AttachmentCleanupWorker(
    IServiceScopeFactory scopeFactory,
    TimeProvider timeProvider,
    ILogger<AttachmentCleanupWorker> logger) : BackgroundService
{
    // The start of the server is busy enough.
    private static readonly TimeSpan _firstDelay = TimeSpan.FromMinutes(1);
    private static readonly TimeSpan _interval = TimeSpan.FromHours(1);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await Task.Delay(_firstDelay, timeProvider, stoppingToken);
        while (true)
        {
            try
            {
                await using var scope = scopeFactory.CreateAsyncScope();
                await scope.ServiceProvider.GetRequiredService<AttachmentCleaner>().DeleteAbandonedAsync(stoppingToken);
            }
            catch (Exception exception) when (exception is not OperationCanceledException)
            {
                LogFailure(exception);
            }

            await Task.Delay(_interval, timeProvider, stoppingToken);
        }
    }

    [LoggerMessage(LogLevel.Error, "Could not delete abandoned attachments")]
    private partial void LogFailure(Exception exception);
}
