using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using RealTimeChat.Api.Authentication;
using RealTimeChat.Api.Errors;
using RealTimeChat.Api.RateLimiting;
using RealTimeChat.Application.Users;

namespace RealTimeChat.Api.Controllers;

[ApiController]
public sealed class AvatarsController(IAvatarService avatarService) : ControllerBase
{
    // Leaves room for the multipart envelope around the file.
    private const int MaxRequestBytes = UserRules.AvatarMaxBytes + (64 * 1024);

    [HttpPut("api/users/me/avatar")]
    [EnableRateLimiting(RateLimitingExtensions.UploadsPolicy)]
    [RequestSizeLimit(MaxRequestBytes)]
    [ProducesResponseType<UserResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> Set(IFormFile file, CancellationToken cancellationToken)
    {
        if (file.Length > UserRules.AvatarMaxBytes)
        {
            return this.ToProblem(UserErrors.InvalidAvatar);
        }

        await using var image = file.OpenReadStream();
        var result = await avatarService.SetAsync(User.GetUserId(), image, cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : this.ToProblem(result.Error);
    }

    [HttpDelete("api/users/me/avatar")]
    [ProducesResponseType<UserResponse>(StatusCodes.Status200OK)]
    public async Task<IActionResult> Remove(CancellationToken cancellationToken)
    {
        var result = await avatarService.RemoveAsync(User.GetUserId(), cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : this.ToProblem(result.Error);
    }

    /// <summary>Anonymous because image elements cannot send access tokens. The ids cannot be guessed.</summary>
    [AllowAnonymous]
    [HttpGet("api/avatars/{id:guid}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Get(Guid id, CancellationToken cancellationToken)
    {
        var image = await avatarService.OpenAsync(id, cancellationToken);
        if (image is null)
        {
            return NotFound();
        }

        Response.Headers.CacheControl = "public, max-age=31536000, immutable";
        Response.Headers.XContentTypeOptions = "nosniff";
        return File(image, "image/webp");
    }
}
