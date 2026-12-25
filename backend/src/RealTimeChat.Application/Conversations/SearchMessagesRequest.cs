using System.Globalization;
using System.Text;
using FluentValidation;

namespace RealTimeChat.Application.Conversations;

/// <param name="Query">Words, or parts of them. A message has to contain all of them, in any order.</param>
/// <param name="ConversationId">Leave it out to search in all conversations of the user.</param>
/// <param name="Cursor">The cursor of the previous page. Leave it out to start at the newest message.</param>
/// <param name="Limit">The page size.</param>
public sealed record SearchMessagesRequest(
    string Query,
    Guid? ConversationId = null,
    Guid? Cursor = null,
    int Limit = 20);

internal sealed class SearchMessagesRequestValidator : AbstractValidator<SearchMessagesRequest>
{
    private const int MinLength = 2;
    private const int MaxLength = 100;

    // Stretches Arabic words. The search ignores it, like the marks above and below letters.
    private const int Tatweel = 0x0640;

    public SearchMessagesRequestValidator()
    {
        // Only counts what the search does not ignore, so that nobody can use it to list everything.
        RuleFor(request => request.Query)
            .Must(query => query.EnumerateRunes().Count(IsSearched) >= MinLength)
            .WithMessage($"Enter at least {MinLength} characters.")
            .MaximumLength(MaxLength);
        RuleFor(request => request.Limit).InclusiveBetween(1, 50);
    }

    private static bool IsSearched(Rune rune) =>
        !Rune.IsWhiteSpace(rune)
        && rune.Value != Tatweel
        && Rune.GetUnicodeCategory(rune) is not UnicodeCategory.NonSpacingMark;
}
