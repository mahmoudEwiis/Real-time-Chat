using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using RealTimeChat.Api.Errors;
using RealTimeChat.Domain.Common;

namespace RealTimeChat.IntegrationTests.Support;

/// <summary>Endpoints that exist only in tests, used to exercise the shared request pipeline.</summary>
[AllowAnonymous]
[ApiController]
[Route("test")]
public class SampleController : ControllerBase
{
    [HttpPost("validated")]
    public IActionResult Validated(SampleRequest request) => Ok(request);

    [HttpGet("throws")]
    public IActionResult Throws() => throw new InvalidOperationException("Sensitive detail");

    [HttpGet("too-large")]
    public IActionResult TooLarge() => throw new BadHttpRequestException("Too large", StatusCodes.Status413PayloadTooLarge);

    [HttpGet("fails/{type}")]
    public IActionResult Fails(ErrorType type) =>
        this.ToProblem(new Error(type, "test.failed", "The test failed."));
}

public sealed record SampleRequest(string Name);

public sealed class SampleRequestValidator : AbstractValidator<SampleRequest>
{
    public SampleRequestValidator() => RuleFor(request => request.Name).MinimumLength(3);
}
