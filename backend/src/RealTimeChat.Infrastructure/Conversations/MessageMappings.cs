using System.Linq.Expressions;
using RealTimeChat.Application.Conversations;
using RealTimeChat.Domain.Conversations;
using RealTimeChat.Infrastructure.Persistence;

namespace RealTimeChat.Infrastructure.Conversations;

internal static class MessageMappings
{
    public static readonly Expression<Func<Attachment, AttachmentResponse>> ToAttachment = attachment =>
        new AttachmentResponse(
            attachment.Id,
            attachment.Kind,
            attachment.FileName,
            attachment.Size,
            attachment.Width,
            attachment.Height);

    /// <param name="dbContext">The database that the messages come from.</param>
    /// <param name="readerId">Who will see the response. Replies must not reveal messages that are hidden from them, or deleted.</param>
    public static Expression<Func<Message, MessageResponse>> ToResponse(ApplicationDbContext dbContext, Guid readerId) =>
        message => new MessageResponse(
            message.Id,
            message.ConversationId,
            message.Number,
            message.Kind,
            message.SenderId,
            dbContext.Users.Where(user => user.Id == message.SenderId).Select(user => user.DisplayName).First(),
            message.ClientId,
            message.Body,
            dbContext.Users
                .Where(user => message.AffectedUserIds.Contains(user.Id))
                .OrderBy(user => user.DisplayName)
                .ThenBy(user => user.Id)
                .Select(user => new AffectedUserResponse(user.Id, user.DisplayName))
                .ToList(),
            dbContext.Messages
                .Where(replied => replied.Id == message.ReplyToId)
                .Select(replied => new
                {
                    replied.Id,
                    replied.Number,
                    replied.SenderId,
                    SenderName = dbContext.Users
                        .Where(user => user.Id == replied.SenderId)
                        .Select(user => user.DisplayName)
                        .First(),
                    Body = replied.Body.Substring(0, RepliedMessageResponse.BodyMaxLength),
                    Attachment = replied.Attachments
                        .AsQueryable()
                        .OrderBy(attachment => attachment.Position)
                        .Select(ToAttachment)
                        .FirstOrDefault(),
                    IsVisible = replied.DeletedAt == null && dbContext.Set<ConversationMember>().Any(member =>
                        member.ConversationId == replied.ConversationId
                        && member.UserId == readerId
                        && member.HiddenUpToNumber < replied.Number),
                })
                .Select(replied => new RepliedMessageResponse(
                    replied.Id,
                    replied.Number,
                    replied.IsVisible ? replied.SenderId : null,
                    replied.IsVisible ? replied.SenderName : null,
                    replied.IsVisible ? replied.Body : null,
                    replied.IsVisible ? replied.Attachment : null))
                .FirstOrDefault(),
            message.Attachments
                .AsQueryable()
                .OrderBy(attachment => attachment.Position)
                .Select(ToAttachment)
                .ToList(),
            message.Reactions
                .OrderBy(reaction => reaction.ReactedAt)
                .ThenBy(reaction => reaction.UserId)
                .Select(reaction => new ReactionResponse(
                    reaction.UserId,
                    dbContext.Users.Where(user => user.Id == reaction.UserId).Select(user => user.DisplayName).First(),
                    reaction.Emoji))
                .ToList(),
            message.SentAt,
            message.EditedAt,
            message.DeletedAt,
            message.ChangeNumber);
}
