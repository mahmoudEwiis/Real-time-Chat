using FluentValidation;
using RealTimeChat.Domain.Conversations;

namespace RealTimeChat.Application.Conversations;

/// <param name="Body">The text. Spaces around it are removed. It can be empty if there are attachments.</param>
/// <param name="ReplyToId">The message that this one answers, if there is one.</param>
/// <param name="AttachmentIds">What the user has uploaded for this message, in the order to show it.</param>
public sealed record SendMessageRequest(
    string Body,
    Guid? ReplyToId = null,
    IReadOnlyList<Guid>? AttachmentIds = null);

internal sealed class SendMessageRequestValidator : AbstractValidator<SendMessageRequest>
{
    public SendMessageRequestValidator()
    {
        RuleFor(request => request.Body).ValidBody().When(request => request.AttachmentIds is not { Count: > 0 });
        RuleFor(request => request.Body)
            .NotNull()
            .MaximumLength(Message.BodyMaxLength)
            .When(request => request.AttachmentIds is { Count: > 0 });
        RuleFor(request => request.AttachmentIds)
            .Must(ids => ids is null || ids.Count <= Message.MaxAttachments)
            .WithMessage($"A message has up to {Message.MaxAttachments} attachments.")
            .Must(ids => ids is null || ids.Distinct().Count() == ids.Count)
            .WithMessage("Each attachment can only be sent once.");
    }
}
