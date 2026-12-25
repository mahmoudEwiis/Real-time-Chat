using FluentValidation;
using RealTimeChat.Domain.Conversations;

namespace RealTimeChat.Application.Conversations;

/// <param name="Body">The text. Spaces around it are removed.</param>
/// <param name="ReplyToId">The message that this one answers, if there is one.</param>
public sealed record SendMessageRequest(string Body, Guid? ReplyToId = null);

internal sealed class SendMessageRequestValidator : AbstractValidator<SendMessageRequest>
{
    public SendMessageRequestValidator() =>
        RuleFor(request => request.Body)
            .NotEmpty()
            .MaximumLength(Message.BodyMaxLength);
}
