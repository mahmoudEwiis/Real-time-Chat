namespace RealTimeChat.Infrastructure.Storage;

/// <summary>An uploaded file in the database. Never load it as a whole; see <see cref="DatabaseFileStream"/>.</summary>
internal sealed class StoredFile
{
    public const int KeyMaxLength = 100;

    public required string Key { get; init; }

    public required byte[] Content { get; init; }
}
