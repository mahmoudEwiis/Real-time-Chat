using FluentValidation;
using RealTimeChat.Domain.Conversations;

namespace RealTimeChat.Application.Conversations;

/// <param name="Body">The text. Spaces around it are removed.</param>
public sealed record SendMessageRequest(string Body);

internal sealed class SendMessageRequestValidator : AbstractValidator<SendMessageRequest>
{
    public SendMessageRequestValidator() =>
        RuleFor(request => request.Body)
            .NotEmpty()
            .MaximumLength(Message.BodyMaxLength)
            // PostgreSQL cannot store this character in text.
            .Must(body => !body.Contains('\0', StringComparison.Ordinal))
            .WithMessage("Remove the invalid characters.");
}
