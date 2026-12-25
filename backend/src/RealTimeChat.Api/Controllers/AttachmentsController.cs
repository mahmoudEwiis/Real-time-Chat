using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Net.Http.Headers;
using RealTimeChat.Api.Authentication;
using RealTimeChat.Api.Errors;
using RealTimeChat.Api.RateLimiting;
using RealTimeChat.Application.Conversations;
using RealTimeChat.Domain.Conversations;

namespace RealTimeChat.Api.Controllers;

[ApiController]
[Route("api/attachments")]
public sealed class AttachmentsController(IAttachmentService attachmentService) : ControllerBase
{
    // Leaves room for the multipart envelope around the file.
    private const int MaxRequestBytes = Attachment.MaxBytes + (64 * 1024);

    /// <summary>Uploads a file. Sending a message with its id shares it. Until then only the user can see it.</summary>
    [HttpPost]
    [EnableRateLimiting(RateLimitingExtensions.AttachmentsPolicy)]
    [RequestSizeLimit(MaxRequestBytes)]
    [ProducesResponseType<AttachmentResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> Upload(IFormFile file, CancellationToken cancellationToken)
    {
        await using var content = file.OpenReadStream();
        var result = await attachmentService.UploadAsync(
            User.GetUserId(), file.FileName, content, cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : this.ToProblem(result.Error);
    }

    /// <summary>Downloads an attachment. Only people who can see its message may do this.</summary>
    [HttpGet("{id:guid}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status304NotModified)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Download(Guid id, CancellationToken cancellationToken)
    {
        var result = await attachmentService.OpenAsync(User.GetUserId(), id, cancellationToken);
        if (!result.IsSuccess)
        {
            return this.ToProblem(result.Error);
        }

        var (attachment, content) = result.Value;
        var isImage = attachment.Kind is AttachmentKind.Image;
        var disposition = new ContentDispositionHeaderValue(isImage ? "inline" : "attachment");
        disposition.SetHttpFileName(attachment.FileName);
        Response.Headers.ContentDisposition = disposition.ToString();
        Response.Headers.XContentTypeOptions = "nosniff";
        // Browsers keep it, but ask every time, because the user can lose access to it.
        Response.Headers.CacheControl = "private, no-cache";

        // The type of an uploaded file is not trusted. A page, for example, could run its scripts here.
        return File(
            content,
            isImage ? "image/webp" : "application/octet-stream",
            lastModified: null,
            new EntityTagHeaderValue($"\"{id:N}\""),
            enableRangeProcessing: true);
    }
}
