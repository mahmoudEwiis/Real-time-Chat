using FluentValidation;

namespace RealTimeChat.Application.Conversations;

/// <param name="MemberIds">Who to add. People who are already members are ignored.</param>
/// <param name="ShareHistory">
/// Whether they can read what was written before. When left out they cannot, so nothing is shared by accident.
/// </param>
public sealed record AddMembersRequest(IReadOnlyList<Guid> MemberIds, bool ShareHistory);

internal sealed class AddMembersRequestValidator : AbstractValidator<AddMembersRequest>
{
    public AddMembersRequestValidator() => RuleFor(request => request.MemberIds).ValidMemberIds();
}
