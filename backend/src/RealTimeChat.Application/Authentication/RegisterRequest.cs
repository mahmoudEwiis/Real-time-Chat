using FluentValidation;
using RealTimeChat.Application.Users;

namespace RealTimeChat.Application.Authentication;

public sealed record RegisterRequest(string UserName, string DisplayName, string Email, string Password);

internal sealed class RegisterRequestValidator : AbstractValidator<RegisterRequest>
{
    public RegisterRequestValidator()
    {
        RuleFor(request => request.UserName)
            .NotEmpty()
            .Length(UserRules.UserNameMinLength, UserRules.UserNameMaxLength)
            .Matches("^[a-zA-Z0-9_.]+$");
        RuleFor(request => request.DisplayName).ValidDisplayName();
        RuleFor(request => request.Email).NotEmpty().EmailAddress().MaximumLength(UserRules.EmailMaxLength);
        RuleFor(request => request.Password)
            .NotEmpty()
            .Length(UserRules.PasswordMinLength, UserRules.PasswordMaxLength);
    }
}
