using FluentValidation;

namespace RealTimeChat.Application.Conversations;

/// <param name="UserId">The member who becomes the owner.</param>
public sealed record TransferOwnershipRequest(Guid UserId);

internal sealed class TransferOwnershipRequestValidator : AbstractValidator<TransferOwnershipRequest>
{
    public TransferOwnershipRequestValidator() => RuleFor(request => request.UserId).NotEmpty();
}
