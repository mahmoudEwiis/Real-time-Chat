using SkiaSharp;

namespace RealTimeChat.IntegrationTests.Support;

internal static class TestImage
{
    // An EXIF block whose only entry says "rotate 90 degrees clockwise to display".
    private static readonly byte[] _rotatedExif =
    [
        0xFF, 0xE1, 0x00, 0x22, .. "Exif\0\0"u8,
        .. "MM"u8, 0x00, 0x2A, 0x00, 0x00, 0x00, 0x08,
        0x00, 0x01, 0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, 0x06, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    ];

    /// <summary>The left half is red, and the right half is blue.</summary>
    public static byte[] Create(int width, int height, SKEncodedImageFormat format)
    {
        using var bitmap = new SKBitmap(width, height);
        using var canvas = new SKCanvas(bitmap);
        using var paint = new SKPaint { Color = SKColors.Red };
        canvas.Clear(SKColors.Blue);
        canvas.DrawRect(0, 0, width / 2f, height, paint);
        canvas.Flush();
        using var data = bitmap.Encode(format, 95);
        return data.ToArray();
    }

    /// <summary>A photo that has to be turned clockwise, so red belongs at the top.</summary>
    public static byte[] CreateRotated(int width, int height)
    {
        var jpeg = Create(width, height, SKEncodedImageFormat.Jpeg);
        return [.. jpeg[..2], .. _rotatedExif, .. jpeg[2..]];
    }
}
