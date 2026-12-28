using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Npgsql;
using NpgsqlTypes;
using RealTimeChat.Application.Storage;
using RealTimeChat.Domain.Common;
using RealTimeChat.Infrastructure.Persistence;

namespace RealTimeChat.Infrastructure.Storage;

/// <summary>
/// Keeps files in the database, for hosts whose disk does not survive a restart. Changes belong to
/// the transaction of the caller, if there is one.
/// </summary>
internal sealed partial class DatabaseFileStorage(
    ApplicationDbContext dbContext,
    IOptions<StorageOptions> options,
    ILogger<DatabaseFileStorage> logger) : IFileStorage
{
    public async Task<Result> SaveAsync(string key, Stream content, CancellationToken cancellationToken)
    {
        // A full database could not store messages either, so files have to stop earlier.
        var used = await dbContext.Set<StoredFile>().SumAsync(file => (long)file.Content.Length, cancellationToken);
        if (used + content.Length > options.Value.DatabaseLimitMegabytes * 1024L * 1024L)
        {
            LogFull(options.Value.DatabaseLimitMegabytes);
            return StorageErrors.Full;
        }

        // As a stream, so that the file is not copied into memory first.
        var parameter = new NpgsqlParameter { Value = content, NpgsqlDbType = NpgsqlDbType.Bytea };

        await dbContext.Database.ExecuteSqlAsync(
            $"INSERT INTO stored_files (key, content) VALUES ({key}, {parameter})", cancellationToken);

        return Result.Success();
    }

    public async Task<Stream?> OpenReadAsync(string key, CancellationToken cancellationToken)
    {
        var length = await dbContext.Set<StoredFile>()
            .Where(file => file.Key == key)
            .Select(file => (int?)file.Content.Length)
            .SingleOrDefaultAsync(cancellationToken);

        return length is null ? null : new DatabaseFileStream(dbContext, key, length.Value);
    }

    public Task DeleteAsync(string key, CancellationToken cancellationToken) =>
        dbContext.Set<StoredFile>().Where(file => file.Key == key).ExecuteDeleteAsync(cancellationToken);

    [LoggerMessage(LogLevel.Warning, "A file was refused because all files may only take {Limit} MB")]
    private partial void LogFull(int limit);
}
