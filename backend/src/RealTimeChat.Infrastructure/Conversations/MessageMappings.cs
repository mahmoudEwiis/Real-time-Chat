using System.Linq.Expressions;
using RealTimeChat.Application.Conversations;
using RealTimeChat.Domain.Conversations;

namespace RealTimeChat.Infrastructure.Conversations;

internal static class MessageMappings
{
    public static readonly Expression<Func<Message, MessageResponse>> ToResponse =
        message => new MessageResponse(
            message.Id,
            message.ConversationId,
            message.Number,
            message.SenderId,
            message.ClientId,
            message.Body,
            message.SentAt);
}
