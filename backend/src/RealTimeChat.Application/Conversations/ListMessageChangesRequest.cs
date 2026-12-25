using FluentValidation;

namespace RealTimeChat.Application.Conversations;

/// <param name="After">The number of the last change that the device knows, or 0 when it knows none.</param>
/// <param name="From">The number of the oldest message that the device has. Older ones do not matter to it.</param>
/// <param name="Limit">The page size.</param>
public sealed record ListMessageChangesRequest(long? After, long? From, int Limit = 100);

internal sealed class ListMessageChangesRequestValidator : AbstractValidator<ListMessageChangesRequest>
{
    public ListMessageChangesRequestValidator()
    {
        RuleFor(request => request.After).NotNull().GreaterThanOrEqualTo(0);
        RuleFor(request => request.From).NotNull().GreaterThanOrEqualTo(1);
        RuleFor(request => request.Limit).InclusiveBetween(1, 100);
    }
}
