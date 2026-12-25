using FluentValidation;

namespace RealTimeChat.Application.Users;

public sealed record UpdateProfileRequest(string DisplayName, string? Bio);

internal sealed class UpdateProfileRequestValidator : AbstractValidator<UpdateProfileRequest>
{
    public UpdateProfileRequestValidator()
    {
        RuleFor(request => request.DisplayName).ValidDisplayName();
        RuleFor(request => request.Bio).MaximumLength(UserRules.BioMaxLength);
    }
}
