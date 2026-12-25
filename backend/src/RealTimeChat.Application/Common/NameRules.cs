using System.Globalization;
using System.Text;
using FluentValidation;

namespace RealTimeChat.Application.Common;

/// <summary>Rules for names that other people see, and by which they recognize a person or a group.</summary>
internal static class NameRules
{
    private const int ZeroWidthNonJoiner = 0x200C;
    private const int ZeroWidthJoiner = 0x200D;

    // Unicode calls these letters or symbols, but they look like spaces.
    private static readonly int[] _blanks = [0x115F, 0x1160, 0x2800, 0x3164, 0xFFA0];

    /// <summary>
    /// Rejects names that look empty, and invisible characters that change how a name is displayed.
    /// They can reverse text, or make two names look the same.
    /// </summary>
    public static IRuleBuilderOptions<T, string> Readable<T>(this IRuleBuilder<T, string> rule) =>
        rule.Must(name => name is null || IsReadable(name))
            .WithMessage("Use visible characters only.");

    internal static bool IsReadable(string name)
    {
        var isVisible = false;
        foreach (var rune in name.EnumerateRunes())
        {
            // Persian words and combined emoji need these two between other characters.
            if (rune.Value is ZeroWidthNonJoiner or ZeroWidthJoiner)
            {
                continue;
            }

            if (IsHidden(rune))
            {
                return false;
            }

            isVisible |= Rune.IsLetterOrDigit(rune) || Rune.IsSymbol(rune) || Rune.IsPunctuation(rune);
        }

        return isVisible;
    }

    /// <summary>Whether a character is invisible, although it changes the text or takes up space.</summary>
    internal static bool IsHidden(Rune rune) =>
        _blanks.Contains(rune.Value) || IsForbidden(Rune.GetUnicodeCategory(rune));

    private static bool IsForbidden(UnicodeCategory category) => category
        is UnicodeCategory.Control
        or UnicodeCategory.Format
        or UnicodeCategory.LineSeparator
        or UnicodeCategory.ParagraphSeparator
        or UnicodeCategory.PrivateUse;
}
