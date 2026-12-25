using System.Text.Json.Serialization;
using RealTimeChat.Application.Common;
using RealTimeChat.Application.Presence;
using RealTimeChat.Application.Users;
using RealTimeChat.Domain.Conversations;

namespace RealTimeChat.Application.Conversations;

/// <summary>Either a group, or a direct conversation with a partner.</summary>
/// <param name="Id">The conversation.</param>
/// <param name="Group">What only groups have. Null for a direct conversation.</param>
/// <param name="Partner">The other person of a direct conversation. Null for a group, like the next ones.</param>
/// <param name="PartnerPresence">Whether the other person is online.</param>
/// <param name="Receipt">How far the user has received and read the conversation.</param>
/// <param name="PartnerReceipt">How far the other person has.</param>
/// <param name="UnreadCount">How many messages of others the user has not read.</param>
/// <param name="LastMessage">The newest message, if there is one.</param>
/// <param name="LastActivityAt">When the newest message was sent, or when the conversation started.</param>
public sealed record ConversationResponse(
    Guid Id,
    GroupResponse? Group,
    UserProfileResponse? Partner,
    PresenceResponse? PartnerPresence,
    ReceiptResponse Receipt,
    ReceiptResponse? PartnerReceipt,
    int UnreadCount,
    MessageResponse? LastMessage,
    DateTimeOffset LastActivityAt);

/// <param name="Name">The name.</param>
/// <param name="MemberCount">How many people are in it, including the user.</param>
/// <param name="Role">What the user may do: "member", "admin" or "owner".</param>
public sealed record GroupResponse(
    string Name,
    int MemberCount,
    [property: JsonConverter(typeof(CamelCaseEnumConverter<MemberRole>))] MemberRole Role);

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
