using Microsoft.AspNetCore.Mvc;
using RealTimeChat.Api.Authentication;
using RealTimeChat.Api.Errors;
using RealTimeChat.Application.Conversations;

namespace RealTimeChat.Api.Controllers;

[ApiController]
[Route("api/conversations/{conversationId:guid}/receipt")]
public sealed class ReceiptsController(IReceiptService receiptService) : ControllerBase
{
    /// <summary>Reports how far the user has received and read the conversation. Safe to repeat.</summary>
    [HttpPut]
    [ProducesResponseType<ReceiptResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Acknowledge(
        Guid conversationId,
        AcknowledgeRequest request,
        CancellationToken cancellationToken)
    {
        var result = await receiptService.AcknowledgeAsync(
            User.GetUserId(), conversationId, request, cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : this.ToProblem(result.Error);
    }
}
