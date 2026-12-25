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

    /// <summary>Renames the group. Only for admins and the owner.</summary>
    [HttpPut("{id:guid}")]
    [ProducesResponseType<ConversationResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Update(Guid id, UpdateGroupRequest request, CancellationToken cancellationToken)
    {
        var result = await groupService.UpdateAsync(User.GetUserId(), id, request, cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : this.ToProblem(result.Error);
    }

    [HttpGet("{id:guid}/members")]
    [ProducesResponseType<IReadOnlyList<GroupMemberResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> ListMembers(Guid id, CancellationToken cancellationToken)
    {
        var result = await groupService.ListMembersAsync(User.GetUserId(), id, cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : this.ToProblem(result.Error);
    }

    /// <summary>Makes somebody an admin, or a plain member again. Only for the owner.</summary>
    [HttpPut("{id:guid}/members/{userId:guid}/role")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> ChangeRole(
        Guid id,
        Guid userId,
        ChangeRoleRequest request,
        CancellationToken cancellationToken)
    {
        var result = await groupService.ChangeRoleAsync(User.GetUserId(), id, userId, request, cancellationToken);

        return result.IsSuccess ? NoContent() : this.ToProblem(result.Error);
    }
}
