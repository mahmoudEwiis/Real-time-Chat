using RealTimeChat.Application.Presence;
using RealTimeChat.Application.Users;

namespace RealTimeChat.Application.Conversations;

/// <param name="Id">The conversation.</param>
/// <param name="Partner">The other person.</param>
/// <param name="PartnerPresence">Whether the other person is online.</param>
/// <param name="Receipt">How far the user has received and read the conversation.</param>
/// <param name="PartnerReceipt">How far the other person has.</param>
/// <param name="UnreadCount">How many messages of others the user has not read.</param>
/// <param name="LastMessage">The newest message, if there is one.</param>
/// <param name="LastActivityAt">When the newest message was sent, or when the conversation started.</param>
public sealed record ConversationResponse(
    Guid Id,
    UserProfileResponse Partner,
    PresenceResponse PartnerPresence,
    ReceiptResponse Receipt,
    ReceiptResponse PartnerReceipt,
    int UnreadCount,
    MessageResponse? LastMessage,
    DateTimeOffset LastActivityAt);

/// <param name="Id">The message.</param>
/// <param name="ConversationId">The conversation it belongs to.</param>
/// <param name="Number">The position in the conversation, starting at 1 and without gaps.</param>
/// <param name="SenderId">The user who sent it.</param>
/// <param name="ClientId">The id chosen by the sender's device.</param>
/// <param name="Body">The text.</param>
/// <param name="SentAt">When the server received it.</param>
public sealed record MessageResponse(
    Guid Id,
    Guid ConversationId,
    long Number,
    Guid SenderId,
    Guid ClientId,
    string Body,
    DateTimeOffset SentAt);
