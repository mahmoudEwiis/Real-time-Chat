using FluentValidation;

namespace RealTimeChat.Application.Conversations;

/// <param name="Cursor">The cursor of the previous page.</param>
/// <param name="Limit">The page size.</param>
public sealed record ListConversationsRequest(string? Cursor = null, int Limit = 30);

internal sealed class ListConversationsRequestValidator : AbstractValidator<ListConversationsRequest>
{
    public ListConversationsRequestValidator()
    {
        RuleFor(request => request.Cursor)
            .Must(cursor => cursor is null || ConversationCursor.TryParse(cursor, out _))
            .WithMessage("Use the cursor of the previous page.");
        RuleFor(request => request.Limit).InclusiveBetween(1, 50);
    }
}
