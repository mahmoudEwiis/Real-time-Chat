using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Npgsql;
using RealTimeChat.Application.Common;
using RealTimeChat.Application.Conversations;
using RealTimeChat.Domain.Common;
using RealTimeChat.Domain.Conversations;
using RealTimeChat.Infrastructure.Persistence;
using RealTimeChat.Infrastructure.Persistence.Configurations;

namespace RealTimeChat.Infrastructure.Conversations;

internal sealed partial class MessageService(
    ApplicationDbContext dbContext,
    TimeProvider timeProvider,
    IChatNotifier notifier,
    AttachmentCleaner attachmentCleaner,
    ILogger<MessageService> logger) : IMessageService
{
    public async Task<Result<MessageResponse>> SendAsync(
        Guid senderId,
        Guid conversationId,
        Guid clientId,
        SendMessageRequest request,
        CancellationToken cancellationToken)
    {
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        // Others who send to it wait here, so every message gets the next number, and a repeated
        // request finds the message of the first one.
        var conversation = await LockAsync(conversationId, cancellationToken);

        // A separate query, because the first one would not notice that the sender was removed while it waited.
        if (conversation is null
            || await FindHiddenUpToAsync(senderId, conversationId, cancellationToken) is not { } hiddenUpTo)
        {
            return ConversationErrors.NotFound;
        }

        var body = request.Body.Trim();
        var attachmentIds = request.AttachmentIds ?? [];
        var existing = await dbContext.Messages
            .Where(message => message.SenderId == senderId && message.ClientId == clientId)
            .Select(MessageMappings.ToResponse(dbContext, senderId))
            .SingleOrDefaultAsync(cancellationToken);
        if (existing is not null)
        {
            // The sender can have deleted it on another device before this one got the answer.
            var isSame = existing.DeletedAt is not null
                || (existing.Body == body
                    && existing.ReplyTo?.Id == request.ReplyToId
                    && existing.Attachments.Select(attachment => attachment.Id).SequenceEqual(attachmentIds));
            return existing.ConversationId == conversationId && isSame
                ? existing
                : MessageErrors.ClientIdReused;
        }

        if (await IsBlockedAsync(senderId, conversation, cancellationToken))
        {
            return ConversationErrors.Blocked;
        }

        Message? replyTo = null;
        if (request.ReplyToId is { } replyToId)
        {
            replyTo = await dbContext.Messages.SingleOrDefaultAsync(
                message => message.Id == replyToId
                    && message.ConversationId == conversationId
                    && message.Kind == MessageKind.Text
                    && message.DeletedAt == null
                    && message.Number > hiddenUpTo,
                cancellationToken);
            if (replyTo is null)
            {
                return MessageErrors.ReplyNotFound;
            }
        }

        IReadOnlyList<Attachment> attachments = [];
        if (attachmentIds.Count > 0)
        {
            attachments = await LockUnsentAttachmentsAsync(senderId, attachmentIds, cancellationToken);
            if (attachments.Count < attachmentIds.Count)
            {
                return AttachmentErrors.NotFound;
            }
        }

        var sent = conversation.Post(senderId, clientId, body, timeProvider.GetUtcNow(), replyTo, attachments);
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
        var response = await GetAsync(sent.Id, senderId);
        await TellMembersAsync(response, notifier.MessageSentAsync);

        return response;
    }

    public async Task<Result<MessageResponse>> EditAsync(
        Guid userId,
        Guid conversationId,
        Guid messageId,
        EditMessageRequest request,
        CancellationToken cancellationToken)
    {
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        // Changes are numbered, so they have to wait for each other as well.
        var conversation = await LockAsync(conversationId, cancellationToken);
        if (conversation is null)
        {
            return ConversationErrors.NotFound;
        }

        var found = await FindOwnTextAsync(
            userId, conversationId, messageId, MessageErrors.NotEditable, cancellationToken);
        if (!found.IsSuccess)
        {
            return found.Error;
        }

        var message = found.Value;
        if (message.DeletedAt is not null)
        {
            return MessageErrors.NotFound;
        }

        var body = request.Body.Trim();
        if (message.Body == body)
        {
            // Also happens when a device tries again because it did not get the answer.
            return await GetAsync(messageId, userId);
        }

        if (await IsBlockedAsync(userId, conversation, cancellationToken))
        {
            return ConversationErrors.Blocked;
        }

        conversation.Edit(message, body, timeProvider.GetUtcNow());
        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        var response = await GetAsync(messageId, userId);
        await TellMembersAsync(response, notifier.MessageEditedAsync);

        return response;
    }

    public async Task<Result<MessageResponse>> DeleteAsync(
        Guid userId,
        Guid conversationId,
        Guid messageId,
        CancellationToken cancellationToken)
    {
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        var conversation = await LockAsync(conversationId, cancellationToken);
        if (conversation is null)
        {
            return ConversationErrors.NotFound;
        }

        var found = await FindOwnTextAsync(
            userId, conversationId, messageId, MessageErrors.NotDeletable, cancellationToken);
        if (!found.IsSuccess)
        {
            return found.Error;
        }

        if (found.Value.DeletedAt is not null)
        {
            // A device that did not get the answer tries again.
            return await GetAsync(messageId, userId);
        }

        await dbContext.Entry(found.Value).Collection(message => message.Attachments).LoadAsync(cancellationToken);
        Guid[] attachmentIds = [.. found.Value.Attachments.Select(attachment => attachment.Id)];
        conversation.Delete(found.Value, timeProvider.GetUtcNow());
        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        var response = await GetAsync(messageId, userId);
        await TellMembersAsync(response, notifier.MessageDeletedAsync);
        await DeleteFilesAsync(attachmentIds);

        return response;
    }

    public async Task<Result<MessageResponse>> ReactAsync(
        Guid userId,
        Guid conversationId,
        Guid messageId,
        string? emoji,
        CancellationToken cancellationToken)
    {
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        var conversation = await LockAsync(conversationId, cancellationToken);
        if (conversation is null)
        {
            return ConversationErrors.NotFound;
        }

        var found = await FindVisibleAsync(userId, conversationId, messageId, cancellationToken);
        if (!found.IsSuccess)
        {
            return found.Error;
        }

        var message = found.Value;
        if (message is not { Kind: MessageKind.Text, DeletedAt: null })
        {
            return MessageErrors.NotFound;
        }

        if (message.Reactions.SingleOrDefault(reaction => reaction.UserId == userId)?.Emoji == emoji)
        {
            return await GetAsync(messageId, userId);
        }

        // Taking something back is always possible, like deleting a message.
        if (emoji is not null && await IsBlockedAsync(userId, conversation, cancellationToken))
        {
            return ConversationErrors.Blocked;
        }

        conversation.React(message, userId, emoji, timeProvider.GetUtcNow());
        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        var response = await GetAsync(messageId, userId);
        await TellMembersAsync(response, notifier.ReactionsChangedAsync);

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
            userId, messages.OrderByDescending(message => message.Number), request.Limit, cancellationToken);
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
            userId,
            dbContext.Messages
                .Where(message => message.ConversationId == conversationId
                    && message.Number > hiddenUpTo
                    && message.Number > request.After)
                .OrderBy(message => message.Number),
            request.Limit,
            cancellationToken);
    }

    public async Task<Result<CursorPage<MessageResponse>>> ListChangesAsync(
        Guid userId,
        Guid conversationId,
        ListMessageChangesRequest request,
        CancellationToken cancellationToken)
    {
        if (await FindHiddenUpToAsync(userId, conversationId, cancellationToken) is not { } hiddenUpTo)
        {
            return ConversationErrors.NotFound;
        }

        return await ToPageAsync(
            userId,
            dbContext.Messages
                .Where(message => message.ConversationId == conversationId
                    && message.ChangeNumber > 0
                    && message.ChangeNumber > request.After
                    && message.Number > hiddenUpTo
                    && (message.Number >= request.From || dbContext.Messages.Any(
                        reply => reply.ReplyToId == message.Id && reply.Number >= request.From)))
                .OrderBy(message => message.ChangeNumber),
            request.Limit,
            cancellationToken,
            message => message.ChangeNumber);
    }

    /// <summary>Makes others who change the conversation wait until the transaction ends.</summary>
    private Task<Conversation?> LockAsync(Guid conversationId, CancellationToken cancellationToken) =>
        dbContext.Conversations
            .FromSql($"SELECT * FROM conversations WHERE id = {conversationId} FOR UPDATE")
            .SingleOrDefaultAsync(cancellationToken);

    /// <summary>Whether one person of a direct conversation blocks the other. Groups are not affected.</summary>
    private async Task<bool> IsBlockedAsync(
        Guid userId,
        Conversation conversation,
        CancellationToken cancellationToken) =>
        conversation.DirectKey is not null
        && await dbContext.BlockedEitherWay(userId).AnyAsync(
            id => dbContext.Set<ConversationMember>().Any(
                member => member.ConversationId == conversation.Id && member.UserId == id),
            cancellationToken);

    /// <summary>
    /// Finds uploads that the user has not sent yet, in the given order, and makes sure that nobody
    /// sends or deletes them at the same moment.
    /// </summary>
    private async Task<IReadOnlyList<Attachment>> LockUnsentAttachmentsAsync(
        Guid userId,
        IReadOnlyList<Guid> ids,
        CancellationToken cancellationToken)
    {
        var attachments = await dbContext.Attachments
            .FromSql(
                $"""
                SELECT * FROM attachments
                WHERE id = ANY({ids.ToArray()}) AND uploader_id = {userId} AND message_id IS NULL
                ORDER BY id
                FOR UPDATE
                """)
            .ToListAsync(cancellationToken);

        return [.. ids.Join(attachments, id => id, attachment => attachment.Id, (_, attachment) => attachment)];
    }

    private async Task DeleteFilesAsync(Guid[] attachmentIds)
    {
        if (attachmentIds.Length == 0)
        {
            return;
        }

        try
        {
            await attachmentCleaner.DeleteAsync(attachmentIds, CancellationToken.None);
        }
        catch (Exception exception)
        {
            // The message is deleted already, and nobody else can open the files. The worker tries again.
            LogCleanupFailure(exception, attachmentIds.Length);
        }
    }

    [LoggerMessage(LogLevel.Error, "Could not delete the {Count} attachments of a deleted message")]
    private partial void LogCleanupFailure(Exception exception, int count);

    /// <summary>Finds a text that the user has written, even if it was deleted.</summary>
    private async Task<Result<Message>> FindOwnTextAsync(
        Guid userId,
        Guid conversationId,
        Guid messageId,
        Error notOwnText,
        CancellationToken cancellationToken)
    {
        var found = await FindVisibleAsync(userId, conversationId, messageId, cancellationToken);

        return !found.IsSuccess || found.Value is { Kind: MessageKind.Text } message && message.SenderId == userId
            ? found
            : notOwnText;
    }

    /// <summary>Finds a message that the user can see, with its reactions, even if it was deleted.</summary>
    private async Task<Result<Message>> FindVisibleAsync(
        Guid userId,
        Guid conversationId,
        Guid messageId,
        CancellationToken cancellationToken)
    {
        if (await FindHiddenUpToAsync(userId, conversationId, cancellationToken) is not { } hiddenUpTo)
        {
            return ConversationErrors.NotFound;
        }

        var message = await dbContext.Messages
            .Include(item => item.Reactions)
            .SingleOrDefaultAsync(
                item => item.Id == messageId && item.ConversationId == conversationId && item.Number > hiddenUpTo,
                cancellationToken);

        return message is null ? MessageErrors.NotFound : message;
    }

    private Task<MessageResponse> GetAsync(Guid messageId, Guid readerId) =>
        dbContext.Messages
            .Where(message => message.Id == messageId)
            .Select(MessageMappings.ToResponse(dbContext, readerId))
            .SingleAsync(CancellationToken.None);

    private async Task TellMembersAsync(
        MessageResponse message,
        Func<IReadOnlyCollection<Guid>, MessageResponse, Task> notifyAsync)
    {
        var members = await dbContext.Set<ConversationMember>()
            .Where(member => member.ConversationId == message.ConversationId
                && member.HiddenUpToNumber < message.Number)
            .Select(member => new { member.UserId, member.HiddenUpToNumber })
            .ToListAsync(CancellationToken.None);
        var repliedNumber = message.ReplyTo?.Number ?? long.MaxValue;
        foreach (var group in members.GroupBy(member => member.HiddenUpToNumber < repliedNumber))
        {
            // People who joined later must not see an older message through a reply to it.
            var visible = group.Key ? message : message with { ReplyTo = message.ReplyTo?.WithoutContent() };
            await notifyAsync([.. group.Select(member => member.UserId)], visible);
        }
    }

    private async Task<CursorPage<MessageResponse>> ToPageAsync(
        Guid readerId,
        IQueryable<Message> messages,
        int limit,
        CancellationToken cancellationToken,
        Func<MessageResponse, long>? getCursor = null)
    {
        // One extra row tells whether there is another page.
        var items = await messages
            .Take(limit + 1)
            .Select(MessageMappings.ToResponse(dbContext, readerId))
            .ToListAsync(cancellationToken);

        if (items.Count <= limit)
        {
            return new CursorPage<MessageResponse>(items, NextCursor: null);
        }

        items.RemoveAt(limit);
        var cursor = getCursor is null ? items[^1].Number : getCursor(items[^1]);
        return new CursorPage<MessageResponse>(items, cursor.ToString(CultureInfo.InvariantCulture));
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
