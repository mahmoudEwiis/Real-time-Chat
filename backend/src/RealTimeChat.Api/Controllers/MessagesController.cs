using Microsoft.AspNetCore.Mvc;
using RealTimeChat.Api.Authentication;
using RealTimeChat.Api.Errors;
using RealTimeChat.Application.Conversations;

namespace RealTimeChat.Api.Controllers;

[ApiController]
[Route("api/conversations/{conversationId:guid}/messages")]
public sealed class MessagesController(IMessageService messageService) : ControllerBase
{
    /// <summary>Sends a message under an id chosen by the client. Safe to repeat.</summary>
    [HttpPut("{clientId:guid}")]
    [ProducesResponseType<MessageResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Send(
        Guid conversationId,
        Guid clientId,
        SendMessageRequest request,
        CancellationToken cancellationToken)
    {
        var result = await messageService.SendAsync(
            User.GetUserId(), conversationId, clientId, request, cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : this.ToProblem(result.Error);
    }
}
