using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using RealTimeChat.Api.Authentication;
using RealTimeChat.Api.Errors;
using RealTimeChat.Api.RateLimiting;
using RealTimeChat.Application.Common;
using RealTimeChat.Application.Conversations;

namespace RealTimeChat.Api.Controllers;

[ApiController]
[Route("api/conversations/{conversationId:guid}/messages")]
public sealed class MessagesController(IMessageService messageService) : ControllerBase
{
    /// <summary>Reads the history from the newest message to the oldest.</summary>
    [HttpGet]
    [ProducesResponseType<CursorPage<MessageResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> List(
        Guid conversationId,
        [FromQuery] ListMessagesRequest request,
        CancellationToken cancellationToken)
    {
        var result = await messageService.ListAsync(User.GetUserId(), conversationId, request, cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : this.ToProblem(result.Error);
    }

    /// <summary>Reads what a device missed while it was offline, from the oldest message to the newest.</summary>
    [HttpGet("missed")]
    [ProducesResponseType<CursorPage<MessageResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> ListMissed(
        Guid conversationId,
        [FromQuery] ListMissedMessagesRequest request,
        CancellationToken cancellationToken)
    {
        var result = await messageService.ListMissedAsync(
            User.GetUserId(), conversationId, request, cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : this.ToProblem(result.Error);
    }

    /// <summary>Sends a message under an id chosen by the client. Safe to repeat.</summary>
    [HttpPut("{clientId:guid}")]
    [EnableRateLimiting(RateLimitingExtensions.MessagesPolicy)]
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

    /// <summary>Reads changes to messages that a device has, from the oldest change to the newest.</summary>
    [HttpGet("changes")]
    [ProducesResponseType<CursorPage<MessageResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> ListChanges(
        Guid conversationId,
        [FromQuery] ListMessageChangesRequest request,
        CancellationToken cancellationToken)
    {
        var result = await messageService.ListChangesAsync(
            User.GetUserId(), conversationId, request, cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : this.ToProblem(result.Error);
    }

    /// <summary>Replaces the text of the user's own message.</summary>
    [HttpPut("{messageId:guid}/body")]
    [EnableRateLimiting(RateLimitingExtensions.MessagesPolicy)]
    [ProducesResponseType<MessageResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Edit(
        Guid conversationId,
        Guid messageId,
        EditMessageRequest request,
        CancellationToken cancellationToken)
    {
        var result = await messageService.EditAsync(
            User.GetUserId(), conversationId, messageId, request, cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : this.ToProblem(result.Error);
    }

    /// <summary>
    /// Deletes the user's own message for everybody. What is left of it is returned, because it
    /// keeps its place in the conversation.
    /// </summary>
    [HttpDelete("{messageId:guid}")]
    [EnableRateLimiting(RateLimitingExtensions.MessagesPolicy)]
    [ProducesResponseType<MessageResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Delete(
        Guid conversationId,
        Guid messageId,
        CancellationToken cancellationToken)
    {
        var result = await messageService.DeleteAsync(
            User.GetUserId(), conversationId, messageId, cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : this.ToProblem(result.Error);
    }

    /// <summary>Sets the user's reaction to a message. It replaces the one they had.</summary>
    [HttpPut("{messageId:guid}/reaction")]
    [EnableRateLimiting(RateLimitingExtensions.MessagesPolicy)]
    [ProducesResponseType<MessageResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public Task<IActionResult> React(
        Guid conversationId,
        Guid messageId,
        ReactRequest request,
        CancellationToken cancellationToken) =>
        SetReactionAsync(conversationId, messageId, request.Emoji, cancellationToken);

    /// <summary>Removes the user's reaction to a message, if they had one.</summary>
    [HttpDelete("{messageId:guid}/reaction")]
    [EnableRateLimiting(RateLimitingExtensions.MessagesPolicy)]
    [ProducesResponseType<MessageResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public Task<IActionResult> RemoveReaction(
        Guid conversationId,
        Guid messageId,
        CancellationToken cancellationToken) =>
        SetReactionAsync(conversationId, messageId, emoji: null, cancellationToken);

    private async Task<IActionResult> SetReactionAsync(
        Guid conversationId,
        Guid messageId,
        string? emoji,
        CancellationToken cancellationToken)
    {
        var result = await messageService.ReactAsync(
            User.GetUserId(), conversationId, messageId, emoji, cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : this.ToProblem(result.Error);
    }
}
