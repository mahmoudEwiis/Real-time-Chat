using System.Text;
using RealTimeChat.Application.Common;
using RealTimeChat.Domain.Conversations;

namespace RealTimeChat.Application.Conversations;

/// <summary>Makes the name of an uploaded file safe to show and to save.</summary>
public static class AttachmentFileName
{
    private const string Fallback = "file";
    private const int ExtensionMaxLength = 20;

    /// <summary>
    /// Removes folders, and invisible characters. Those could reverse a part of the name, so that a
    /// program looks like a picture.
    /// </summary>
    public static string Clean(string? name)
    {
        var visible = new StringBuilder();
        foreach (var rune in name.AsSpan()[((name?.LastIndexOfAny(['/', '\\']) ?? -1) + 1)..].EnumerateRunes())
        {
            if (!NameRules.IsHidden(rune))
            {
                visible.Append(rune);
            }
        }

        // Windows ignores dots and spaces at the end, so they would hide the real extension.
        var cleaned = visible.ToString().Trim().TrimEnd('.', ' ');
        return cleaned.Length == 0 ? Fallback : Shorten(cleaned);
    }

    private static string Shorten(string name)
    {
        if (name.Length <= Attachment.FileNameMaxLength)
        {
            return name;
        }

        var extension = Path.GetExtension(name);
        if (extension.Length > ExtensionMaxLength)
        {
            extension = string.Empty;
        }

        var length = Attachment.FileNameMaxLength - extension.Length;
        if (char.IsHighSurrogate(name[length - 1]))
        {
            length--;
        }

        return name[..length] + extension;
    }
}
