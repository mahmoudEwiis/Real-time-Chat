using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using RealTimeChat.Application.Common;
using RealTimeChat.Application.Conversations;
using RealTimeChat.Domain.Common;
using RealTimeChat.Domain.Conversations;
using RealTimeChat.Infrastructure.Persistence;
using RealTimeChat.Infrastructure.Persistence.Configurations;

namespace RealTimeChat.Infrastructure.Conversations;

internal sealed class MessageService(
    ApplicationDbContext dbContext,
    TimeProvider timeProvider,
    IChatNotifier notifier) : IMessageService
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
            .SingleOrDefaultAsync(cancellationToken);

        // A separate query, because the first one would not notice that the sender was removed while it waited.
        if (conversation is null || !await dbContext.Set<ConversationMember>().AnyAsync(
            member => member.ConversationId == conversationId && member.UserId == senderId, cancellationToken))
        {
            return ConversationErrors.NotFound;
        }

        var body = request.Body.Trim();
        var existing = await dbContext.Messages
            .Where(message => message.SenderId == senderId && message.ClientId == clientId)
            .Select(MessageMappings.ToResponse(dbContext))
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

        // The message is sent now, so tell the others even when the sender disconnects at this moment.
        var response = await dbContext.Messages
            .Where(message => message.Id == sent.Id)
            .Select(MessageMappings.ToResponse(dbContext))
            .SingleAsync(CancellationToken.None);
        var memberIds = await dbContext.Conversations
            .Where(item => item.Id == conversationId)
            .SelectMany(item => item.Members)
            .Select(member => member.UserId)
            .ToListAsync(CancellationToken.None);
        await notifier.MessageSentAsync(memberIds, response);

        return response;
    }

    public async Task<Result<CursorPage<MessageResponse>>> ListAsync(
        Guid userId,
        Guid conversationId,
        ListMessagesRequest request,
        CancellationToken cancellationToken)
    {
        if (await FindHiddenUpToAsync(userId, conversationId, cancellationToken) is not { } hiddenUpTo)
        {
            return ConversationErrors.NotFound;
        }

        var messages = dbContext.Messages.Where(message =>
            message.ConversationId == conversationId && message.Number > hiddenUpTo);
        if (request.Cursor is { } oldestNumber)
        {
            messages = messages.Where(message => message.Number < oldestNumber);
        }

        return await ToPageAsync(
            messages.OrderByDescending(message => message.Number), request.Limit, cancellationToken);
    }

    public async Task<Result<CursorPage<MessageResponse>>> ListMissedAsync(
        Guid userId,
        Guid conversationId,
        ListMissedMessagesRequest request,
        CancellationToken cancellationToken)
    {
        if (await FindHiddenUpToAsync(userId, conversationId, cancellationToken) is not { } hiddenUpTo)
        {
            return ConversationErrors.NotFound;
        }

        return await ToPageAsync(
            dbContext.Messages
                .Where(message => message.ConversationId == conversationId
                    && message.Number > hiddenUpTo
                    && message.Number > request.After)
                .OrderBy(message => message.Number),
            request.Limit,
            cancellationToken);
    }

    private async Task<CursorPage<MessageResponse>> ToPageAsync(
        IQueryable<Message> messages,
        int limit,
        CancellationToken cancellationToken)
    {
        // One extra row tells whether there is another page.
        var items = await messages
            .Take(limit + 1)
            .Select(MessageMappings.ToResponse(dbContext))
            .ToListAsync(cancellationToken);

        if (items.Count <= limit)
        {
            return new CursorPage<MessageResponse>(items, NextCursor: null);
        }

        items.RemoveAt(limit);
        return new CursorPage<MessageResponse>(items, items[^1].Number.ToString(CultureInfo.InvariantCulture));
    }

    /// <summary>Returns up to which number messages are hidden from the user, or null if they are not a member.</summary>
    private Task<long?> FindHiddenUpToAsync(
        Guid userId,
        Guid conversationId,
        CancellationToken cancellationToken) =>
        dbContext.Set<ConversationMember>()
            .Where(member => member.ConversationId == conversationId && member.UserId == userId)
            .Select(member => (long?)member.HiddenUpToNumber)
            .SingleOrDefaultAsync(cancellationToken);
}
