using FluentValidation;

namespace RealTimeChat.Application.Conversations;

/// <param name="After">The number of the last message that the device has, or 0 when it has none.</param>
/// <param name="Limit">The page size.</param>
public sealed record ListMissedMessagesRequest(long? After, int Limit = 100);

internal sealed class ListMissedMessagesRequestValidator : AbstractValidator<ListMissedMessagesRequest>
{
    public ListMissedMessagesRequestValidator()
    {
        // Required, because forgetting it would silently load the conversation from its beginning.
        RuleFor(request => request.After).NotNull().GreaterThanOrEqualTo(0);
        RuleFor(request => request.Limit).InclusiveBetween(1, 100);
    }
}
