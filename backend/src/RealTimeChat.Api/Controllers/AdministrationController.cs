using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RealTimeChat.Api.Authentication;
using RealTimeChat.Api.Errors;
using RealTimeChat.Application.Administration;
using RealTimeChat.Application.Common;

namespace RealTimeChat.Api.Controllers;

/// <summary>Only for administrators. All changes are safe to repeat.</summary>
[ApiController]
[Route("api/administration")]
[Authorize(Roles = Roles.Administrator)]
[ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden)]
public sealed class AdministrationController(IAdministrationService administrationService) : ControllerBase
{
    [HttpGet("reports")]
    [ProducesResponseType<CursorPage<ReportResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> ListReports(
        [FromQuery] ListReportsRequest request,
        CancellationToken cancellationToken) =>
        Ok(await administrationService.ListReportsAsync(request, cancellationToken));

    [HttpPut("reports/{id:guid}/resolution")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> ResolveReport(Guid id, CancellationToken cancellationToken)
    {
        var result = await administrationService.ResolveReportAsync(User.GetUserId(), id, cancellationToken);

        return result.IsSuccess ? NoContent() : this.ToProblem(result.Error);
    }

    [HttpDelete("reports/{id:guid}/resolution")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> ReopenReport(Guid id, CancellationToken cancellationToken)
    {
        var result = await administrationService.ReopenReportAsync(id, cancellationToken);

        return result.IsSuccess ? NoContent() : this.ToProblem(result.Error);
    }

    [HttpPut("users/{id:guid}/suspension")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> SuspendUser(Guid id, CancellationToken cancellationToken)
    {
        var result = await administrationService.SuspendUserAsync(User.GetUserId(), id, cancellationToken);

        return result.IsSuccess ? NoContent() : this.ToProblem(result.Error);
    }

    [HttpDelete("users/{id:guid}/suspension")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> EndSuspension(Guid id, CancellationToken cancellationToken)
    {
        var result = await administrationService.EndSuspensionAsync(User.GetUserId(), id, cancellationToken);

        return result.IsSuccess ? NoContent() : this.ToProblem(result.Error);
    }
}
