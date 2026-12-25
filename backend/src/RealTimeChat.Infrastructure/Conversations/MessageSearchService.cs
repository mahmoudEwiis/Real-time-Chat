using Microsoft.EntityFrameworkCore;
using RealTimeChat.Application.Common;
using RealTimeChat.Application.Conversations;
using RealTimeChat.Domain.Common;
using RealTimeChat.Domain.Conversations;
using RealTimeChat.Infrastructure.Identity;
using RealTimeChat.Infrastructure.Persistence;
using RealTimeChat.Infrastructure.Persistence.Configurations;

namespace RealTimeChat.Infrastructure.Conversations;

internal sealed class MessageSearchService(ApplicationDbContext dbContext) : IMessageSearchService
{
    public async Task<Result<CursorPage<FoundMessageResponse>>> SearchAsync(
        Guid userId,
        SearchMessagesRequest request,
        CancellationToken cancellationToken)
    {
        var memberships = dbContext.Set<ConversationMember>().Where(member => member.UserId == userId);
        if (request.ConversationId is { } conversationId)
        {
            memberships = memberships.Where(member => member.ConversationId == conversationId);
            if (!await memberships.AnyAsync(cancellationToken))
            {
                return ConversationErrors.NotFound;
            }
        }

        var messages = dbContext.Messages.Where(message =>
            message.Kind == MessageKind.Text
            && message.DeletedAt == null
            && memberships.Any(member =>
                member.ConversationId == message.ConversationId && member.HiddenUpToNumber < message.Number));
        foreach (var word in request.Query.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries))
        {
            var pattern = SearchText.Containing(word);
            messages = messages.Where(message => EF.Functions.Like(
                EF.Property<string>(message, ConversationConfiguration.SearchTextProperty),
                SearchText.Normalize(pattern),
                SearchText.LikeEscape));
        }

        // The ids start with the time, so they put messages of different conversations in order.
        if (request.Cursor is { } oldestId)
        {
            messages = messages.Where(message => message.Id < oldestId);
        }

        // One extra row tells whether there is another page.
        var page = messages.OrderByDescending(message => message.Id).Take(request.Limit + 1);
        var responses = await page
            .Select(MessageMappings.ToResponse(dbContext, userId))
            .ToListAsync(cancellationToken);

        var hasMore = responses.Count > request.Limit;
        if (hasMore)
        {
            responses.RemoveAt(request.Limit);
        }

        var ids = responses.Select(message => message.ConversationId).Distinct().ToArray();
        var places = await dbContext.Conversations
            .Where(conversation => ids.Contains(conversation.Id))
            .Select(conversation => new
            {
                conversation.Id,
                conversation.Name,
                Partner = dbContext.Users
                    .Where(user => conversation.Name == null
                        && user.Id != userId
                        && conversation.Members.Any(member => member.UserId == user.Id))
                    .Select(UserMappings.ToProfile)
                    .FirstOrDefault(),
            })
            .ToDictionaryAsync(conversation => conversation.Id, cancellationToken);

        return new CursorPage<FoundMessageResponse>(
            responses.ConvertAll(message => new FoundMessageResponse(
                message, places[message.ConversationId].Name, places[message.ConversationId].Partner)),
            hasMore ? responses[^1].Id.ToString() : null);
    }
}
