using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using RealTimeChat.Api.Authentication;
using RealTimeChat.Api.Errors;
using RealTimeChat.Api.RateLimiting;
using RealTimeChat.Application.Reports;

namespace RealTimeChat.Api.Controllers;

/// <summary>Brings messages and people to the attention of the administrators. Safe to repeat.</summary>
[ApiController]
[Route("api/reports")]
[EnableRateLimiting(RateLimitingExtensions.ReportsPolicy)]
[ProducesResponseType(StatusCodes.Status204NoContent)]
[ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
[ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
public sealed class ReportsController(IReportService reportService) : ControllerBase
{
    [HttpPut("messages/{messageId:guid}")]
    public async Task<IActionResult> ReportMessage(
        Guid messageId,
        ReportRequest request,
        CancellationToken cancellationToken)
    {
        var result = await reportService.ReportMessageAsync(User.GetUserId(), messageId, request, cancellationToken);

        return result.IsSuccess ? NoContent() : this.ToProblem(result.Error);
    }

    [HttpPut("users/{userId:guid}")]
    public async Task<IActionResult> ReportUser(
        Guid userId,
        ReportRequest request,
        CancellationToken cancellationToken)
    {
        var result = await reportService.ReportUserAsync(User.GetUserId(), userId, request, cancellationToken);

        return result.IsSuccess ? NoContent() : this.ToProblem(result.Error);
    }
}
