using FluentValidation;
using Microsoft.AspNetCore.Mvc;

namespace RealTimeChat.IntegrationTests.Support;

/// <summary>Endpoints that exist only in tests, used to exercise the shared request pipeline.</summary>
[ApiController]
[Route("test")]
public class SampleController : ControllerBase
{
    [HttpPost("validated")]
    public IActionResult Validated(SampleRequest request) => Ok(request);
}

public sealed record SampleRequest(string Name);

public sealed class SampleRequestValidator : AbstractValidator<SampleRequest>
{
    public SampleRequestValidator() => RuleFor(request => request.Name).MinimumLength(3);
}
