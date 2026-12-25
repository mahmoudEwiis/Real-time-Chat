using FluentValidation;

namespace RealTimeChat.Application.Conversations;

/// <param name="Body">The new text. Spaces around it are removed.</param>
public sealed record EditMessageRequest(string Body);

internal sealed class EditMessageRequestValidator : AbstractValidator<EditMessageRequest>
{
    public EditMessageRequestValidator() => RuleFor(request => request.Body).ValidBody();
}
