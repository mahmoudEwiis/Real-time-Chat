using Microsoft.EntityFrameworkCore;
using RealTimeChat.Application.Storage;
using RealTimeChat.Infrastructure.Persistence;

namespace RealTimeChat.Infrastructure.Conversations;

/// <summary>Deletes attachments that belong to no message, together with their files.</summary>
public sealed class AttachmentCleaner(
    ApplicationDbContext dbContext,
    IFileStorage storage,
    TimeProvider timeProvider)
{
    private const int BatchSize = 100;

    /// <summary>How long somebody can take to send what they uploaded.</summary>
    private static readonly TimeSpan _patience = TimeSpan.FromDays(1);

    public static string GetKey(Guid attachmentId) => $"attachments/{attachmentId:N}";

    /// <summary>Deletes what was uploaded long ago but never sent.</summary>
    public async Task DeleteAbandonedAsync(CancellationToken cancellationToken)
    {
        var before = timeProvider.GetUtcNow() - _patience;
        int count;
        do
        {
            count = await DeleteAsync(
                $"""
                SELECT * FROM attachments
                WHERE message_id IS NULL AND uploaded_at < {before}
                ORDER BY uploaded_at LIMIT {BatchSize}
                FOR UPDATE SKIP LOCKED
                """,
                cancellationToken);
        }
        while (count == BatchSize);
    }

    /// <summary>Deletes what a message had before it was deleted.</summary>
    public Task DeleteAsync(IReadOnlyCollection<Guid> ids, CancellationToken cancellationToken) =>
        DeleteAsync(
            $"SELECT * FROM attachments WHERE message_id IS NULL AND id = ANY({ids.ToArray()}) ORDER BY id FOR UPDATE",
            cancellationToken);

    /// <param name="query">Locks the rows, so that nobody can send them while their files disappear.</param>
    /// <param name="cancellationToken">Stops before the rows are deleted.</param>
    private async Task<int> DeleteAsync(FormattableString query, CancellationToken cancellationToken)
    {
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        var attachments = await dbContext.Attachments.FromSql(query).ToListAsync(cancellationToken);
        foreach (var attachment in attachments)
        {
            // Files go first. If something fails, the rows are still there to try again.
            await storage.DeleteAsync(GetKey(attachment.Id), cancellationToken);
        }

        dbContext.Attachments.RemoveRange(attachments);
        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return attachments.Count;
    }
}
