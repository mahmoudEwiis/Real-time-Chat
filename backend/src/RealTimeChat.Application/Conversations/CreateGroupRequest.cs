using FluentValidation;

namespace RealTimeChat.Application.Conversations;

/// <param name="Name">The name. Spaces around it are removed.</param>
/// <param name="MemberIds">The other members. The user who creates the group is always one.</param>
public sealed record CreateGroupRequest(string Name, IReadOnlyList<Guid> MemberIds);

internal sealed class CreateGroupRequestValidator : AbstractValidator<CreateGroupRequest>
{
    public CreateGroupRequestValidator()
    {
        RuleFor(request => request.Name).ValidGroupName();
        RuleFor(request => request.MemberIds).ValidMemberIds();
    }
}
