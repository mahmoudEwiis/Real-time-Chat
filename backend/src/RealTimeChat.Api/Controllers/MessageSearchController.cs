using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using RealTimeChat.Api.Authentication;
using RealTimeChat.Api.Errors;
using RealTimeChat.Api.RateLimiting;
using RealTimeChat.Application.Common;
using RealTimeChat.Application.Conversations;

namespace RealTimeChat.Api.Controllers;

[ApiController]
[Route("api/messages")]
public sealed class MessageSearchController(IMessageSearchService searchService) : ControllerBase
{
    /// <summary>Finds messages by their text, in one conversation or in all of the user's.</summary>
    [HttpGet]
    [EnableRateLimiting(RateLimitingExtensions.SearchPolicy)]
    [ProducesResponseType<CursorPage<FoundMessageResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Search(
        [FromQuery] SearchMessagesRequest request,
        CancellationToken cancellationToken)
    {
        var result = await searchService.SearchAsync(User.GetUserId(), request, cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : this.ToProblem(result.Error);
    }
}
