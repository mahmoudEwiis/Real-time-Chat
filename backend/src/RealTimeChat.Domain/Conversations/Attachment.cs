using RealTimeChat.Domain.Common;

namespace RealTimeChat.Domain.Conversations;

public enum AttachmentKind
{
    File,
    Image,
}

/// <summary>
/// A file that somebody uploaded for a message. It is uploaded first and sent afterwards, so for a
/// while it belongs to no message.
/// </summary>
public sealed class Attachment : Entity
{
    public const int FileNameMaxLength = 200;
    public const int MaxBytes = 20 * 1024 * 1024;

    private Attachment()
    {
    }

    public Guid UploaderId { get; private set; }

    /// <summary>The message that shows it. Null until it is sent, and after the message was deleted.</summary>
    public Guid? MessageId { get; private set; }

    /// <summary>The place among the attachments of the message, starting at 0.</summary>
    public int Position { get; private set; }

    public AttachmentKind Kind { get; private set; }

    public string FileName { get; private set; } = null!;

    /// <summary>The size in bytes.</summary>
    public long Size { get; private set; }

    /// <summary>The width in pixels. Only images have one.</summary>
    public int? Width { get; private set; }

    /// <summary>The height in pixels. Only images have one.</summary>
    public int? Height { get; private set; }

    public DateTimeOffset UploadedAt { get; private set; }

    public static Attachment CreateFile(Guid uploaderId, string fileName, long size, DateTimeOffset now) =>
        new()
        {
            UploaderId = uploaderId,
            Kind = AttachmentKind.File,
            FileName = fileName,
            Size = size,
            UploadedAt = now,
        };

    public static Attachment CreateImage(
        Guid uploaderId,
        string fileName,
        long size,
        int width,
        int height,
        DateTimeOffset now) =>
        new()
        {
            UploaderId = uploaderId,
            Kind = AttachmentKind.Image,
            FileName = fileName,
            Size = size,
            Width = width,
            Height = height,
            UploadedAt = now,
        };

    internal void Send(Message message, int position)
    {
        if (MessageId is not null || UploaderId != message.SenderId)
        {
            throw new InvalidOperationException("People can only send what they uploaded, and only once.");
        }

        MessageId = message.Id;
        Position = position;
    }
}
