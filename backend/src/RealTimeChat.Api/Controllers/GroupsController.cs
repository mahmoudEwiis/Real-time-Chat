using Microsoft.AspNetCore.Mvc;
using RealTimeChat.Api.Authentication;
using RealTimeChat.Api.Errors;
using RealTimeChat.Application.Conversations;

namespace RealTimeChat.Api.Controllers;

/// <summary>Manages groups. Reading them and writing to them works like in every other conversation.</summary>
[ApiController]
[Route("api/groups")]
public sealed class GroupsController(IGroupService groupService) : ControllerBase
{
    [HttpPost]
    [ProducesResponseType<ConversationResponse>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Create(CreateGroupRequest request, CancellationToken cancellationToken)
    {
        var result = await groupService.CreateAsync(User.GetUserId(), request, cancellationToken);

        return result.IsSuccess
            ? CreatedAtAction(nameof(ConversationsController.Get), "Conversations", new { result.Value.Id }, result.Value)
            : this.ToProblem(result.Error);
    }
}
