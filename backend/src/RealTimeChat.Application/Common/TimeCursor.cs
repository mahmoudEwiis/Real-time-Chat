using System.Diagnostics.CodeAnalysis;
using System.Globalization;

namespace RealTimeChat.Application.Common;

/// <summary>The last item of a page that is sorted by time. The id separates items with the same time.</summary>
public sealed record TimeCursor(DateTimeOffset Time, Guid Id)
{
    public override string ToString() =>
        string.Create(CultureInfo.InvariantCulture, $"{Time.UtcTicks}_{Id:N}");

    public static bool TryParse(string text, [NotNullWhen(true)] out TimeCursor? cursor)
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

        cursor = new TimeCursor(new DateTimeOffset(ticks, TimeSpan.Zero), id);
        return true;
    }
}
