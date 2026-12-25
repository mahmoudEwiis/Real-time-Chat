using FluentValidation;
using RealTimeChat.Domain.Conversations;

namespace RealTimeChat.Application.Conversations;

/// <param name="Name">The new name. Spaces around it are removed.</param>
public sealed record UpdateGroupRequest(string Name);

internal sealed class UpdateGroupRequestValidator : AbstractValidator<UpdateGroupRequest>
{
    public UpdateGroupRequestValidator() =>
        RuleFor(request => request.Name).NotEmpty().MaximumLength(Conversation.GroupNameMaxLength);
}
