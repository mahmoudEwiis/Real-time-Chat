using System.Linq.Expressions;
using RealTimeChat.Application.Conversations;
using RealTimeChat.Domain.Conversations;
using RealTimeChat.Infrastructure.Persistence;

namespace RealTimeChat.Infrastructure.Conversations;

internal static class MessageMappings
{
    public static Expression<Func<Message, MessageResponse>> ToResponse(ApplicationDbContext dbContext) =>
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
            message.SentAt);
}
