using Microsoft.EntityFrameworkCore;
using RealTimeChat.Application.Conversations;
using RealTimeChat.Domain.Common;
using RealTimeChat.Domain.Conversations;
using RealTimeChat.Infrastructure.Persistence;

namespace RealTimeChat.Infrastructure.Conversations;

internal sealed class ReceiptService(ApplicationDbContext dbContext, IChatNotifier notifier) : IReceiptService
{
    public async Task<Result<ReceiptResponse>> AcknowledgeAsync(
        Guid userId,
        Guid conversationId,
        AcknowledgeRequest request,
        CancellationToken cancellationToken)
    {
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        // Locks only this membership. Two devices of the user wait for each other, senders do not.
        var member = await dbContext.Set<ConversationMember>()
            .FromSql($"""
                SELECT * FROM conversation_members
                WHERE conversation_id = {conversationId} AND user_id = {userId}
                FOR UPDATE
                """)
            .SingleOrDefaultAsync(cancellationToken);
        if (member is null)
        {
            return ConversationErrors.NotFound;
        }

        var lastMessageNumber = await dbContext.Conversations
            .Where(conversation => conversation.Id == conversationId)
            .Select(conversation => conversation.LastMessageNumber)
            .SingleAsync(cancellationToken);

        var changed = member.Acknowledge(request.DeliveredNumber, request.ReadNumber, lastMessageNumber);
        var receipt = new ReceiptResponse(member.DeliveredNumber, member.ReadNumber);
        if (!changed)
        {
            return receipt;
        }

        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        // It is stored now, so tell the others even when the device disconnects at this moment.
        var memberIds = await dbContext.Conversations
            .Where(conversation => conversation.Id == conversationId)
            .SelectMany(conversation => conversation.Members)
            .Select(item => item.UserId)
            .ToListAsync(CancellationToken.None);
        await notifier.ReceiptChangedAsync(memberIds, new ReceiptChangedEvent(conversationId, userId, receipt));

        return receipt;
    }
}
