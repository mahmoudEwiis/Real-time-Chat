using FluentValidation;

namespace RealTimeChat.Application.Conversations;

/// <param name="Cursor">The cursor of the previous page. Leave it out to start at the newest message.</param>
/// <param name="Limit">The page size.</param>
public sealed record ListMessagesRequest(long? Cursor = null, int Limit = 50);

internal sealed class ListMessagesRequestValidator : AbstractValidator<ListMessagesRequest>
{
    public ListMessagesRequestValidator()
    {
        RuleFor(request => request.Cursor).GreaterThan(0);
        RuleFor(request => request.Limit).InclusiveBetween(1, 100);
    }
}
