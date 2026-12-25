using FluentValidation;
using RealTimeChat.Domain.Conversations;

namespace RealTimeChat.Application.Conversations;

/// <param name="Name">The name. Spaces around it are removed.</param>
/// <param name="MemberIds">The other members. The user who creates the group is always one.</param>
public sealed record CreateGroupRequest(string Name, IReadOnlyList<Guid> MemberIds);

internal sealed class CreateGroupRequestValidator : AbstractValidator<CreateGroupRequest>
{
    private const int MaxOthers = Conversation.GroupMaxMembers - 1;

    public CreateGroupRequestValidator()
    {
        RuleFor(request => request.Name).NotEmpty().MaximumLength(Conversation.GroupNameMaxLength);
        RuleFor(request => request.MemberIds)
            .NotEmpty()
            .Must(ids => ids is null || ids.Count <= MaxOthers)
            .WithMessage($"Choose up to {MaxOthers} people.");
    }
}
