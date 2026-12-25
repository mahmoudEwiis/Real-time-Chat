using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace RealTimeChat.IntegrationTests.Support;

/// <summary>Has no attribute on the first action on purpose, to prove that endpoints are secured by default.</summary>
[ApiController]
[Route("test/secured")]
public class SecuredSampleController : ControllerBase
{
    [HttpGet]
    public IActionResult WhoAmI() => Ok(User.Identity!.Name);

    [HttpGet("admin")]
    [Authorize(Roles = "Admin")]
    public IActionResult AdminOnly() => Ok();
}
