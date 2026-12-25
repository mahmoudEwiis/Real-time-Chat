using RealTimeChat.Domain.Common;

namespace RealTimeChat.Application.Conversations;

public interface IAttachmentService
{
    /// <summary>
    /// Stores a file that the user can send with a message afterwards. Images are made smaller, and
    /// lose hidden data such as where they were taken.
    /// </summary>
    /// <param name="userId">Who uploads it.</param>
    /// <param name="fileName">The name on their device. It is not trusted.</param>
    /// <param name="content">The file. It must be possible to read it from the start again.</param>
    /// <param name="cancellationToken">Stops the upload.</param>
    Task<Result<AttachmentResponse>> UploadAsync(
        Guid userId,
        string? fileName,
        Stream content,
        CancellationToken cancellationToken);

    /// <summary>Opens an attachment of a message that the user can see, or one that they have not sent yet.</summary>
    Task<Result<AttachmentContent>> OpenAsync(Guid userId, Guid attachmentId, CancellationToken cancellationToken);
}

/// <param name="Attachment">What is known about it.</param>
/// <param name="Content">The file. The caller closes it. Images are always WebP.</param>
public sealed record AttachmentContent(AttachmentResponse Attachment, Stream Content);
