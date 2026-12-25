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
/// <param name="PartnerPresence">Whether the other person is online. Null while one of them blocks the other.</param>
/// <param name="Receipt">How far the user has received and read the conversation.</param>
/// <param name="PartnerReceipt">How far the other person has.</param>
/// <param name="IsPartnerBlocked">Whether the user has blocked the other person.</param>
/// <param name="CanWrite">False while one person of a direct conversation blocks the other.</param>
/// <param name="UnreadCount">How many texts of others the user has not read.</param>
/// <param name="LastMessage">The newest message, if there is one.</param>
/// <param name="LastActivityAt">When the newest message was sent, or when the conversation started.</param>
public sealed record ConversationResponse(
    Guid Id,
    GroupResponse? Group,
    UserProfileResponse? Partner,
    PresenceResponse? PartnerPresence,
    ReceiptResponse Receipt,
    ReceiptResponse? PartnerReceipt,
    bool IsPartnerBlocked,
    bool CanWrite,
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
/// <param name="Kind">Either "text", or how the sender changed the group, like "membersAdded".</param>
/// <param name="SenderId">The user who sent it.</param>
/// <param name="SenderName">Their display name. They may have left the group.</param>
/// <param name="ClientId">The id chosen by the sender's device.</param>
/// <param name="Body">The text, or the name of a group that was created or renamed. Otherwise empty, also when it was deleted.</param>
/// <param name="AffectedUsers">The other people whom a change of the group was about.</param>
/// <param name="ReplyTo">The message that this one answers, if there is one.</param>
/// <param name="Attachments">The files and images that were sent with it. The text is empty if there is only this.</param>
/// <param name="Reactions">How people reacted to it, from the oldest reaction to the newest.</param>
/// <param name="SentAt">When the server received it.</param>
/// <param name="EditedAt">When the text was last edited, if it was.</param>
/// <param name="DeletedAt">When the sender deleted it, if they did.</param>
/// <param name="ChangeNumber">Grows with every change, so the version with the highest one is the current one.</param>
public sealed record MessageResponse(
    Guid Id,
    Guid ConversationId,
    long Number,
    [property: JsonConverter(typeof(CamelCaseEnumConverter<MessageKind>))] MessageKind Kind,
    Guid SenderId,
    string SenderName,
    Guid ClientId,
    string Body,
    IReadOnlyList<AffectedUserResponse> AffectedUsers,
    RepliedMessageResponse? ReplyTo,
    IReadOnlyList<AttachmentResponse> Attachments,
    IReadOnlyList<ReactionResponse> Reactions,
    DateTimeOffset SentAt,
    DateTimeOffset? EditedAt,
    DateTimeOffset? DeletedAt,
    long ChangeNumber);

/// <param name="UserId">Who reacted. Everybody has up to one reaction.</param>
/// <param name="DisplayName">Their display name.</param>
/// <param name="Emoji">The reaction.</param>
public sealed record ReactionResponse(Guid UserId, string DisplayName, string Emoji);

/// <param name="Id">The user.</param>
/// <param name="DisplayName">Their display name.</param>
public sealed record AffectedUserResponse(Guid Id, string DisplayName);

/// <summary>
/// Enough of a message to recognize it. Only the id and the number are set when it was deleted, and
/// for people who joined the group later and cannot see what was written before.
/// </summary>
/// <param name="Id">The message.</param>
/// <param name="Number">Its position in the conversation.</param>
/// <param name="SenderId">The user who sent it.</param>
/// <param name="SenderName">Their display name.</param>
/// <param name="Body">The beginning of the text.</param>
/// <param name="Attachment">The first attachment, if there is one.</param>
public sealed record RepliedMessageResponse(
    Guid Id,
    long Number,
    Guid? SenderId,
    string? SenderName,
    string? Body,
    AttachmentResponse? Attachment)
{
    public const int BodyMaxLength = 200;

    public RepliedMessageResponse WithoutContent() =>
        new(Id, Number, SenderId: null, SenderName: null, Body: null, Attachment: null);
}
