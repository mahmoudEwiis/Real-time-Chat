using RealTimeChat.Domain.Common;

namespace RealTimeChat.Application.Conversations;

public static class MessageErrors
{
    public static readonly Error ClientIdReused =
        Error.Conflict("messages.client_id_reused", "This client id already belongs to a different message.");

    /// <summary>Also used for messages of the system, deleted ones, and those that the sender cannot see.</summary>
    public static readonly Error ReplyNotFound =
        Error.NotFound("messages.reply_not_found", "The message to reply to does not exist in this conversation.");

    public static readonly Error NotFound =
        Error.NotFound("messages.not_found", "The message does not exist in this conversation.");

    public static readonly Error NotEditable =
        Error.Forbidden("messages.not_editable", "You can only edit texts that you have written.");

    public static readonly Error NotDeletable =
        Error.Forbidden("messages.not_deletable", "You can only delete texts that you have written.");
}
