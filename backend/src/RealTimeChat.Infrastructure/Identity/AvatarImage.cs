using SkiaSharp;

namespace RealTimeChat.Infrastructure.Identity;

/// <summary>
/// Turns an untrusted upload into a square WebP image. Encoding the pixels again removes metadata
/// such as GPS coordinates and anything else hidden in the original file.
/// </summary>
internal static class AvatarImage
{
    private const int Size = 512;
    private const int Quality = 85;

    // Small files can describe enormous images, so check before allocating memory for the pixels.
    private const long MaxPixels = 40_000_000;

    /// <summary>Returns null when the data is not a supported image.</summary>
    public static Stream? Create(Stream upload)
    {
        using var data = SKData.Create(upload);
        using var codec = data is null ? null : SKCodec.Create(data);

        if (codec is null
            || codec.EncodedFormat is not (SKEncodedImageFormat.Jpeg or SKEncodedImageFormat.Png or SKEncodedImageFormat.Webp)
            || (long)codec.Info.Width * codec.Info.Height > MaxPixels)
        {
            return null;
        }

        using var bitmap = SKBitmap.Decode(codec);
        if (bitmap is null)
        {
            return null;
        }

        using var source = SKImage.FromBitmap(bitmap);
        using var surface = SKSurface.Create(new SKImageInfo(Size, Size));
        var canvas = surface.Canvas;
        canvas.Clear(SKColors.Transparent);

        // The crop is centred, so the orientation can be corrected by turning the result around its centre.
        canvas.Translate(Size / 2f, Size / 2f);
        ApplyOrientation(canvas, codec.EncodedOrigin);
        canvas.Translate(-Size / 2f, -Size / 2f);

        var side = Math.Min(source.Width, source.Height);
        var crop = SKRect.Create((source.Width - side) / 2f, (source.Height - side) / 2f, side, side);
        canvas.DrawImage(
            source,
            crop,
            SKRect.Create(Size, Size),
            new SKSamplingOptions(SKFilterMode.Linear, SKMipmapMode.Linear));

        using var result = surface.Snapshot();
        using var encoded = result.Encode(SKEncodedImageFormat.Webp, Quality);
        return new MemoryStream(encoded.ToArray(), writable: false);
    }

    private static void ApplyOrientation(SKCanvas canvas, SKEncodedOrigin origin)
    {
        var (mirror, degrees) = origin switch
        {
            SKEncodedOrigin.TopRight => (true, 0),
            SKEncodedOrigin.BottomRight => (false, 180),
            SKEncodedOrigin.BottomLeft => (true, 180),
            SKEncodedOrigin.LeftTop => (true, 90),
            SKEncodedOrigin.RightTop => (false, 90),
            SKEncodedOrigin.RightBottom => (true, 270),
            SKEncodedOrigin.LeftBottom => (false, 270),
            _ => (false, 0),
        };

        if (mirror)
        {
            canvas.Scale(-1, 1);
        }

        canvas.RotateDegrees(degrees);
    }
}
