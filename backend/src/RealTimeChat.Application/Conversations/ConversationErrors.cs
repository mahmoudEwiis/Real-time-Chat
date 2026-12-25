using RealTimeChat.Domain.Common;

namespace RealTimeChat.Application.Conversations;

public static class ConversationErrors
{
    public static readonly Error WithSelf =
        Error.Validation("conversations.with_self", "Choose someone else to talk to.");

    /// <summary>Also used when the user is not a member, so that nobody learns which conversations exist.</summary>
    public static readonly Error NotFound =
        Error.NotFound("conversations.not_found", "The conversation does not exist.");

    /// <summary>Does not say who blocked whom.</summary>
    public static readonly Error Blocked =
        Error.Forbidden("conversations.blocked", "You cannot write to this person.");
}
