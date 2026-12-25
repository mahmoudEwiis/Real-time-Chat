using FluentValidation;

namespace RealTimeChat.Application.Users;

/// <param name="Query">Part of a user name or display name.</param>
/// <param name="Cursor">The cursor of the previous page.</param>
/// <param name="Limit">The page size.</param>
public sealed record SearchUsersRequest(string Query, string? Cursor = null, int Limit = 20);

internal sealed class SearchUsersRequestValidator : AbstractValidator<SearchUsersRequest>
{
    public SearchUsersRequestValidator()
    {
        // Counted after trimming, so that spaces cannot be used to list everyone.
        RuleFor(request => request.Query)
            .Must(query => query.Trim().Length >= 2)
            .WithMessage("Enter at least 2 characters.")
            .MaximumLength(UserRules.DisplayNameMaxLength);
        RuleFor(request => request.Cursor).MaximumLength(UserRules.UserNameMaxLength);
        RuleFor(request => request.Limit).InclusiveBetween(1, 50);
    }
}
