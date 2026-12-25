using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using RealTimeChat.Api.Authentication;
using RealTimeChat.Api.Errors;
using RealTimeChat.Api.RateLimiting;
using RealTimeChat.Application.Common;
using RealTimeChat.Application.Conversations;

namespace RealTimeChat.Api.Controllers;

[ApiController]
[Route("api/conversations")]
public sealed class ConversationsController(IConversationService conversationService) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType<CursorPage<ConversationResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> List(
        [FromQuery] ListConversationsRequest request,
        CancellationToken cancellationToken) =>
        Ok(await conversationService.ListAsync(User.GetUserId(), request, cancellationToken));

    [HttpGet("{id:guid}")]
    [ProducesResponseType<ConversationResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Get(Guid id, CancellationToken cancellationToken)
    {
        var result = await conversationService.GetAsync(User.GetUserId(), id, cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : this.ToProblem(result.Error);
    }

    /// <summary>Opens the conversation with a user, and starts it the first time. Safe to repeat.</summary>
    [HttpPut("direct/{userId:guid}")]
    [EnableRateLimiting(RateLimitingExtensions.ConversationChangesPolicy)]
    [ProducesResponseType<ConversationResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> OpenDirect(Guid userId, CancellationToken cancellationToken)
    {
        var result = await conversationService.OpenDirectAsync(User.GetUserId(), userId, cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : this.ToProblem(result.Error);
    }
}
