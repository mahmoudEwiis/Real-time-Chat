using Microsoft.AspNetCore.Mvc;
using RealTimeChat.Api.Authentication;
using RealTimeChat.Api.Errors;
using RealTimeChat.Application.Authentication;

namespace RealTimeChat.Api.Controllers;

[ApiController]
[Route("api/sessions")]
public sealed class SessionsController(ISessionService sessionService) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType<IReadOnlyList<SessionResponse>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> List(CancellationToken cancellationToken) =>
        Ok(await sessionService.ListAsync(User.GetUserId(), User.GetSessionId(), cancellationToken));

    [HttpDelete("{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Revoke(Guid id, CancellationToken cancellationToken)
    {
        var result = await sessionService.RevokeAsync(User.GetUserId(), id, cancellationToken);

        return result.IsSuccess ? NoContent() : this.ToProblem(result.Error);
    }

    [HttpDelete("others")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> RevokeOthers(CancellationToken cancellationToken)
    {
        await sessionService.RevokeOthersAsync(User.GetUserId(), User.GetSessionId(), cancellationToken);
        return NoContent();
    }
}
