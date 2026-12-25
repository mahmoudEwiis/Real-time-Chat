using Microsoft.EntityFrameworkCore;
using Npgsql;
using RealTimeChat.Application.Common;
using RealTimeChat.Application.Conversations;
using RealTimeChat.Application.Presence;
using RealTimeChat.Application.Users;
using RealTimeChat.Domain.Common;
using RealTimeChat.Domain.Conversations;
using RealTimeChat.Infrastructure.Identity;
using RealTimeChat.Infrastructure.Persistence;
using RealTimeChat.Infrastructure.Persistence.Configurations;

namespace RealTimeChat.Infrastructure.Conversations;

internal sealed class ConversationService(
    ApplicationDbContext dbContext,
    IPresenceTracker presence,
    TimeProvider timeProvider) : IConversationService
{
    public async Task<Result<ConversationResponse>> OpenDirectAsync(
        Guid userId,
        Guid otherUserId,
        CancellationToken cancellationToken)
    {
        if (userId == otherUserId)
        {
            return ConversationErrors.WithSelf;
        }

        if (!await dbContext.Users.AnyAsync(user => user.Id == otherUserId, cancellationToken))
        {
            return UserErrors.NotFound;
        }

        var directKey = Conversation.CreateDirectKey(userId, otherUserId);
        var existing = dbContext.Conversations.Where(conversation => conversation.DirectKey == directKey);

        if (!await existing.AnyAsync(cancellationToken))
        {
            if (await dbContext.BlockedEitherWay(userId).ContainsAsync(otherUserId, cancellationToken))
            {
                return ConversationErrors.Blocked;
            }

            dbContext.Conversations.Add(Conversation.StartDirect(userId, otherUserId, timeProvider.GetUtcNow()));
            try
            {
                await dbContext.SaveChangesAsync(cancellationToken);
            }
            catch (DbUpdateException exception) when (exception.InnerException is PostgresException
            {
                SqlState: PostgresErrorCodes.UniqueViolation,
                ConstraintName: ConversationConfiguration.DirectKeyIndex,
            })
            {
                // The other person, or another tab, started it at the same moment. Use theirs.
            }
        }

        return WithPresence(await Project(existing, userId).SingleAsync(cancellationToken));
    }

    public async Task<Result<ConversationResponse>> GetAsync(
        Guid userId,
        Guid conversationId,
        CancellationToken cancellationToken)
    {
        var conversation = await Project(OfUser(userId).Where(item => item.Id == conversationId), userId)
            .SingleOrDefaultAsync(cancellationToken);

        return conversation is null ? ConversationErrors.NotFound : WithPresence(conversation);
    }

    public async Task<CursorPage<ConversationResponse>> ListAsync(
        Guid userId,
        ListConversationsRequest request,
        CancellationToken cancellationToken)
    {
        var conversations = OfUser(userId).Where(conversation =>
            conversation.LastMessageNumber > 0 || conversation.Name != null);

        if (request.Cursor is not null && ConversationCursor.TryParse(request.Cursor, out var last))
        {
            conversations = conversations.Where(conversation => EF.Functions.LessThan(
                ValueTuple.Create(conversation.LastActivityAt, conversation.Id),
                ValueTuple.Create(last.LastActivityAt, last.Id)));
        }

        // One extra row tells whether there is another page.
        var page = conversations
            .OrderByDescending(conversation => conversation.LastActivityAt)
            .ThenByDescending(conversation => conversation.Id)
            .Take(request.Limit + 1);
        var items = await Project(page, userId).ToListAsync(cancellationToken);
        items = items.ConvertAll(WithPresence);

        if (items.Count <= request.Limit)
        {
            return new CursorPage<ConversationResponse>(items, NextCursor: null);
        }

        items.RemoveAt(request.Limit);
        var cursor = new ConversationCursor(items[^1].LastActivityAt, items[^1].Id);
        return new CursorPage<ConversationResponse>(items, cursor.ToString());
    }

    private IQueryable<Conversation> OfUser(Guid userId) =>
        dbContext.Conversations.Where(conversation => conversation.Members.Any(member => member.UserId == userId));

    // Connections are only known in memory. The query fills in when the partner was last seen.
    private ConversationResponse WithPresence(ConversationResponse conversation) =>
        conversation is { Partner: not null, CanWrite: true } && presence.IsOnline(conversation.Partner.Id)
            ? conversation with { PartnerPresence = new PresenceResponse(IsOnline: true, LastSeenAt: null) }
            : conversation;

    private IQueryable<ConversationResponse> Project(IQueryable<Conversation> conversations, Guid userId)
    {
        var blockedIds = dbContext.BlockedEitherWay(userId);

        return conversations.Select(conversation => new ConversationResponse(
            conversation.Id,
            conversation.Name == null
                ? null
                : new GroupResponse(
                    conversation.Name,
                    conversation.Members.Count,
                    conversation.Members
                        .Where(member => member.UserId == userId)
                        .Select(member => member.Role)
                        .First()),
            dbContext.Users
                .Where(user => conversation.Name == null
                    && user.Id != userId
                    && conversation.Members.Any(member => member.UserId == user.Id))
                .Select(UserMappings.ToProfile)
                .FirstOrDefault(),
            dbContext.Users
                .Where(user => conversation.Name == null
                    && user.Id != userId
                    && conversation.Members.Any(member => member.UserId == user.Id)
                    && !blockedIds.Contains(user.Id))
                .Select(user => new PresenceResponse(false, user.LastSeenAt))
                .FirstOrDefault(),
            conversation.Members
                .Where(member => member.UserId == userId)
                .Select(member => new ReceiptResponse(member.DeliveredNumber, member.ReadNumber))
                .First(),
            conversation.Members
                .Where(member => conversation.Name == null && member.UserId != userId)
                .Select(member => new ReceiptResponse(member.DeliveredNumber, member.ReadNumber))
                .FirstOrDefault(),
            conversation.Name == null && conversation.Members.Any(member =>
                dbContext.UserBlocks.Any(block => block.BlockerId == userId && block.BlockedId == member.UserId)),
            conversation.Name != null || !conversation.Members.Any(member => blockedIds.Contains(member.UserId)),
            dbContext.Messages.Count(message => message.ConversationId == conversation.Id
                && message.Kind == MessageKind.Text
                && message.DeletedAt == null
                && message.SenderId != userId
                && message.Number > conversation.Members
                    .Where(member => member.UserId == userId)
                    .Select(member => member.ReadNumber)
                    .First()),
            dbContext.Messages
                .Where(message => message.ConversationId == conversation.Id
                    && message.Number == conversation.LastMessageNumber
                    && message.Number > conversation.Members
                        .Where(member => member.UserId == userId)
                        .Select(member => member.HiddenUpToNumber)
                        .First())
                .Select(MessageMappings.ToResponse(dbContext, userId))
                .FirstOrDefault(),
            conversation.LastActivityAt));
    }
}
