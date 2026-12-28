using Microsoft.EntityFrameworkCore;
using RealTimeChat.Application.Conversations;
using RealTimeChat.Application.Storage;
using RealTimeChat.Domain.Common;
using RealTimeChat.Domain.Conversations;
using RealTimeChat.Infrastructure.Imaging;
using RealTimeChat.Infrastructure.Persistence;

namespace RealTimeChat.Infrastructure.Conversations;

internal sealed class AttachmentService(
    ApplicationDbContext dbContext,
    IFileStorage storage,
    TimeProvider timeProvider) : IAttachmentService
{
    /// <summary>Enough for a large screen. The original photo of a phone would only load slower.</summary>
    private const int ImageMaxSide = 2048;

    // The pixels of one large photo take 200 MB, so only a few are in memory at the same time.
    private static readonly SemaphoreSlim _imageSlots = new(2);

    public async Task<Result<AttachmentResponse>> UploadAsync(
        Guid userId,
        string? fileName,
        Stream content,
        CancellationToken cancellationToken)
    {
        if (content.Length is 0 or > Attachment.MaxBytes)
        {
            return AttachmentErrors.InvalidFile;
        }

        var name = AttachmentFileName.Clean(fileName);
        var header = new byte[UploadedImage.HeaderLength];
        var headerLength = await content.ReadAtLeastAsync(
            header, header.Length, throwOnEndOfStream: false, cancellationToken);
        content.Position = 0;

        if (!UploadedImage.IsImage(header.AsSpan(0, headerLength)))
        {
            return await SaveAsync(
                Attachment.CreateFile(userId, name, content.Length, timeProvider.GetUtcNow()), content, cancellationToken);
        }

        if (await ShrinkAsync(content, cancellationToken) is not { } image)
        {
            return AttachmentErrors.InvalidImage;
        }

        await using var pixels = image.Content;
        var imageName = AttachmentFileName.Clean(Path.ChangeExtension(name, ".webp"));
        return await SaveAsync(
            Attachment.CreateImage(
                userId, imageName, pixels.Length, image.Width, image.Height, timeProvider.GetUtcNow()),
            pixels,
            cancellationToken);
    }

    public async Task<Result<AttachmentContent>> OpenAsync(
        Guid userId,
        Guid attachmentId,
        CancellationToken cancellationToken)
    {
        var attachment = await dbContext.Attachments
            .Where(item => item.Id == attachmentId)
            .Where(item => item.MessageId == null
                ? item.UploaderId == userId
                : dbContext.Messages.Any(message => message.Id == item.MessageId
                    && dbContext.Set<ConversationMember>().Any(member =>
                        member.ConversationId == message.ConversationId
                        && member.UserId == userId
                        && member.HiddenUpToNumber < message.Number)))
            .Select(MessageMappings.ToAttachment)
            .SingleOrDefaultAsync(cancellationToken);

        return attachment is not null
            && await storage.OpenReadAsync(AttachmentCleaner.GetKey(attachmentId), cancellationToken) is { } content
            ? new AttachmentContent(attachment, content)
            : AttachmentErrors.NotFound;
    }

    private async Task<Result<AttachmentResponse>> SaveAsync(
        Attachment attachment,
        Stream content,
        CancellationToken cancellationToken)
    {
        // First the row: the cleaner finds it when the file cannot be stored, but it would never
        // find a file without a row.
        dbContext.Attachments.Add(attachment);
        await dbContext.SaveChangesAsync(cancellationToken);
        var saved = await storage.SaveAsync(AttachmentCleaner.GetKey(attachment.Id), content, cancellationToken);
        if (!saved.IsSuccess)
        {
            return saved.Error;
        }

        return new AttachmentResponse(
            attachment.Id,
            attachment.Kind,
            attachment.FileName,
            attachment.Size,
            attachment.Width,
            attachment.Height);
    }

    private static async Task<(MemoryStream Content, int Width, int Height)?> ShrinkAsync(
        Stream content,
        CancellationToken cancellationToken)
    {
        await _imageSlots.WaitAsync(cancellationToken);
        try
        {
            using var image = UploadedImage.Decode(content);
            if (image is null)
            {
                return null;
            }

            var scale = Math.Min(1, (double)ImageMaxSide / Math.Max(image.Width, image.Height));
            var width = Math.Max(1, (int)Math.Round(image.Width * scale));
            var height = Math.Max(1, (int)Math.Round(image.Height * scale));
            return (image.Draw(width, height), width, height);
        }
        finally
        {
            _imageSlots.Release();
        }
    }
}
