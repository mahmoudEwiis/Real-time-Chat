using System.Diagnostics.CodeAnalysis;
using System.Globalization;

namespace RealTimeChat.Application.Conversations;

/// <summary>The last conversation of a page. The id separates conversations with the same time.</summary>
public sealed record ConversationCursor(DateTimeOffset LastActivityAt, Guid Id)
{
    public override string ToString() =>
        string.Create(CultureInfo.InvariantCulture, $"{LastActivityAt.UtcTicks}_{Id:N}");

    public static bool TryParse(string text, [NotNullWhen(true)] out ConversationCursor? cursor)
    {
        cursor = null;
        var parts = text.Split('_');

        if (parts.Length != 2
            || !long.TryParse(parts[0], NumberStyles.None, CultureInfo.InvariantCulture, out var ticks)
            || ticks > DateTimeOffset.MaxValue.UtcTicks
            || !Guid.TryParseExact(parts[1], "N", out var id))
        {
            return false;
        }

        cursor = new ConversationCursor(new DateTimeOffset(ticks, TimeSpan.Zero), id);
        return true;
    }
}
