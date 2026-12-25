using RealTimeChat.Domain.Common;

namespace RealTimeChat.Application.Conversations;

public interface IGroupService
{
    /// <summary>Starts a group with the user as its owner, and tells the members about it.</summary>
    Task<Result<ConversationResponse>> CreateAsync(
        Guid userId,
        CreateGroupRequest request,
        CancellationToken cancellationToken);
}

/// <summary>The user became a member. The conversation itself can be read from the API.</summary>
public sealed record ConversationAddedEvent(Guid ConversationId);
