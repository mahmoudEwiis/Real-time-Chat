using FluentValidation;
using RealTimeChat.Application.Users;

namespace RealTimeChat.Application.Authentication;

/// <param name="Login">The user name or the email.</param>
/// <param name="Password">The account password.</param>
public sealed record LoginRequest(string Login, string Password);

internal sealed class LoginRequestValidator : AbstractValidator<LoginRequest>
{
    public LoginRequestValidator()
    {
        RuleFor(request => request.Login).NotEmpty().MaximumLength(UserRules.EmailMaxLength);
        RuleFor(request => request.Password).NotEmpty().MaximumLength(UserRules.PasswordMaxLength);
    }
}
