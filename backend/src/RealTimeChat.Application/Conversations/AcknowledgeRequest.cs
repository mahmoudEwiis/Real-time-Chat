using FluentValidation;

namespace RealTimeChat.Application.Conversations;

/// <param name="DeliveredNumber">The newest message that reached the device.</param>
/// <param name="ReadNumber">The newest message that the user has read. Leave it out when they read nothing new.</param>
public sealed record AcknowledgeRequest(long DeliveredNumber, long ReadNumber = 0);

internal sealed class AcknowledgeRequestValidator : AbstractValidator<AcknowledgeRequest>
{
    public AcknowledgeRequestValidator()
    {
        RuleFor(request => request.DeliveredNumber).GreaterThanOrEqualTo(0);
        RuleFor(request => request.ReadNumber).GreaterThanOrEqualTo(0);
    }
}
