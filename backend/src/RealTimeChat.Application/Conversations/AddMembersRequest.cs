using FluentValidation;

namespace RealTimeChat.Application.Conversations;

/// <param name="MemberIds">Who to add. People who are already members are ignored.</param>
public sealed record AddMembersRequest(IReadOnlyList<Guid> MemberIds);

internal sealed class AddMembersRequestValidator : AbstractValidator<AddMembersRequest>
{
    public AddMembersRequestValidator() => RuleFor(request => request.MemberIds).ValidMemberIds();
}
