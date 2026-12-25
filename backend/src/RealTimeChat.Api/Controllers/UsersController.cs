using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using RealTimeChat.Api.Authentication;
using RealTimeChat.Api.Errors;
using RealTimeChat.Api.RateLimiting;
using RealTimeChat.Application.Common;
using RealTimeChat.Application.Users;

namespace RealTimeChat.Api.Controllers;

[ApiController]
[Route("api/users")]
public sealed class UsersController(IUserService userService) : ControllerBase
{
    // "me" can never be a user name, because names have at least three characters.
    [HttpGet("me")]
    [ProducesResponseType<UserResponse>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetAccount(CancellationToken cancellationToken)
    {
        var result = await userService.GetAccountAsync(User.GetUserId(), cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : this.ToProblem(result.Error);
    }

    [HttpPut("me")]
    [ProducesResponseType<UserResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> UpdateProfile(UpdateProfileRequest request, CancellationToken cancellationToken)
    {
        var result = await userService.UpdateProfileAsync(User.GetUserId(), request, cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : this.ToProblem(result.Error);
    }

    [HttpGet]
    [EnableRateLimiting(RateLimitingExtensions.SearchPolicy)]
    [ProducesResponseType<CursorPage<UserProfileResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> Search(
        [FromQuery] SearchUsersRequest request,
        CancellationToken cancellationToken) =>
        Ok(await userService.SearchAsync(User.GetUserId(), request, cancellationToken));

    [HttpGet("{userName}")]
    [ProducesResponseType<UserProfileResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetProfile(string userName, CancellationToken cancellationToken)
    {
        var result = await userService.GetProfileAsync(userName, cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : this.ToProblem(result.Error);
    }
}
