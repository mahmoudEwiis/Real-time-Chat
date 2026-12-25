using Microsoft.EntityFrameworkCore;
using Npgsql;
using RealTimeChat.Application.Conversations;
using RealTimeChat.Domain.Common;
using RealTimeChat.Infrastructure.Persistence;
using RealTimeChat.Infrastructure.Persistence.Configurations;

namespace RealTimeChat.Infrastructure.Conversations;

internal sealed class MessageService(ApplicationDbContext dbContext, TimeProvider timeProvider) : IMessageService
{
    public async Task<Result<MessageResponse>> SendAsync(
        Guid senderId,
        Guid conversationId,
        Guid clientId,
        SendMessageRequest request,
        CancellationToken cancellationToken)
    {
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        // Locks the conversation until the message is saved. Others who send to it wait here, so every
        // message gets the next number, and a repeated request finds the message of the first one.
        var conversation = await dbContext.Conversations
            .FromSql($"SELECT * FROM conversations WHERE id = {conversationId} FOR UPDATE")
            .Where(item => item.Members.Any(member => member.UserId == senderId))
            .SingleOrDefaultAsync(cancellationToken);
        if (conversation is null)
        {
            return ConversationErrors.NotFound;
        }

        var body = request.Body.Trim();
        var existing = await dbContext.Messages
            .Where(message => message.SenderId == senderId && message.ClientId == clientId)
            .Select(MessageMappings.ToResponse)
            .SingleOrDefaultAsync(cancellationToken);
        if (existing is not null)
        {
            return existing.ConversationId == conversationId && existing.Body == body
                ? existing
                : MessageErrors.ClientIdReused;
        }

        var sent = conversation.Post(senderId, clientId, body, timeProvider.GetUtcNow());
        dbContext.Messages.Add(sent);
        try
        {
            await dbContext.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException exception) when (exception.InnerException is PostgresException
        {
            SqlState: PostgresErrorCodes.UniqueViolation,
            ConstraintName: ConversationConfiguration.ClientIdIndex,
        })
        {
            // The same id was used in another conversation at this moment, which the lock does not cover.
            return MessageErrors.ClientIdReused;
        }

        await transaction.CommitAsync(cancellationToken);

        return await dbContext.Messages
            .Where(message => message.Id == sent.Id)
            .Select(MessageMappings.ToResponse)
            .SingleAsync(cancellationToken);
    }
}
