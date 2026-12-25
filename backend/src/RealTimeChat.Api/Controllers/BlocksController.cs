using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using RealTimeChat.Api.Authentication;
using RealTimeChat.Api.Errors;
using RealTimeChat.Api.RateLimiting;
using RealTimeChat.Application.Users;

namespace RealTimeChat.Api.Controllers;

/// <summary>The people whom the signed-in user has blocked. Nobody can see who has blocked them.</summary>
[ApiController]
[Route("api/blocks")]
public sealed class BlocksController(IBlockService blockService) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType<IReadOnlyList<UserProfileResponse>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> List(CancellationToken cancellationToken) =>
        Ok(await blockService.ListAsync(User.GetUserId(), cancellationToken));

    [HttpPut("{userId:guid}")]
    [EnableRateLimiting(RateLimitingExtensions.ConversationChangesPolicy)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Block(Guid userId, CancellationToken cancellationToken)
    {
        var result = await blockService.BlockAsync(User.GetUserId(), userId, cancellationToken);

        return result.IsSuccess ? NoContent() : this.ToProblem(result.Error);
    }

    [HttpDelete("{userId:guid}")]
    [EnableRateLimiting(RateLimitingExtensions.ConversationChangesPolicy)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Unblock(Guid userId, CancellationToken cancellationToken)
    {
        await blockService.UnblockAsync(User.GetUserId(), userId, cancellationToken);

        return NoContent();
    }
}
