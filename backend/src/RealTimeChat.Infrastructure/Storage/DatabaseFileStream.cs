using Microsoft.EntityFrameworkCore;
using RealTimeChat.Infrastructure.Persistence;

namespace RealTimeChat.Infrastructure.Storage;

/// <summary>
/// Reads a file from the database in parts. Only one part is in memory, and a slow download does not
/// occupy a connection to the database while it waits.
/// </summary>
internal sealed class DatabaseFileStream(ApplicationDbContext dbContext, string key, int length) : Stream
{
    private const int PartLength = 1024 * 1024;

    private byte[] _part = [];
    private long _partStart;
    private long _position;

    public override bool CanRead => true;

    public override bool CanSeek => true;

    public override bool CanWrite => false;

    public override long Length => length;

    public override long Position
    {
        get => _position;
        set
        {
            ArgumentOutOfRangeException.ThrowIfNegative(value);
            _position = value;
        }
    }

    public override async ValueTask<int> ReadAsync(Memory<byte> buffer, CancellationToken cancellationToken = default)
    {
        if (_position >= length || buffer.IsEmpty)
        {
            return 0;
        }

        if (_position < _partStart || _position >= _partStart + _part.Length)
        {
            await LoadPartAsync(cancellationToken);
        }

        var available = _part.AsMemory((int)(_position - _partStart));
        var count = Math.Min(available.Length, buffer.Length);
        available[..count].CopyTo(buffer);
        _position += count;

        return count;
    }

    public override Task<int> ReadAsync(byte[] buffer, int offset, int count, CancellationToken cancellationToken) =>
        ReadAsync(buffer.AsMemory(offset, count), cancellationToken).AsTask();

    public override int Read(byte[] buffer, int offset, int count) =>
        throw new NotSupportedException("The database is only read asynchronously.");

    public override long Seek(long offset, SeekOrigin origin) =>
        Position = origin switch
        {
            SeekOrigin.Begin => offset,
            SeekOrigin.Current => _position + offset,
            SeekOrigin.End => length + offset,
            _ => throw new ArgumentOutOfRangeException(nameof(origin)),
        };

    public override void Flush()
    {
    }

    public override void SetLength(long value) => throw new NotSupportedException();

    public override void Write(byte[] buffer, int offset, int count) => throw new NotSupportedException();

    private async Task LoadPartAsync(CancellationToken cancellationToken)
    {
        // SQL counts from 1.
        var start = (int)_position + 1;
        var parts = await dbContext.Database
            .SqlQuery<byte[]>(
                $"""SELECT substring(content FROM {start} FOR {PartLength}) AS "Value" FROM stored_files WHERE key = {key}""")
            .ToListAsync(cancellationToken);

        _part = parts is [{ Length: > 0 } part]
            ? part
            : throw new IOException("The file was deleted while it was read.");
        _partStart = _position;
    }
}
