using SkiaSharp;

namespace RealTimeChat.Infrastructure.Imaging;

/// <summary>
/// An untrusted image. It is only used to draw a new one, because encoding the pixels again removes
/// metadata such as GPS coordinates and anything else hidden in the original file.
/// </summary>
internal sealed class UploadedImage : IDisposable
{
    /// <summary>How many bytes <see cref="IsImage"/> needs.</summary>
    public const int HeaderLength = 12;

    private const int Quality = 85;

    // Small files can describe enormous images, so check before allocating memory for the pixels.
    private const long MaxPixels = 50_000_000;

    private readonly SKImage _pixels;
    private readonly SKEncodedOrigin _origin;

    private UploadedImage(SKImage pixels, SKEncodedOrigin origin) => (_pixels, _origin) = (pixels, origin);

    /// <summary>The width as people see it. Cameras often store photos lying on their side.</summary>
    public int Width => IsOnItsSide ? _pixels.Height : _pixels.Width;

    public int Height => IsOnItsSide ? _pixels.Width : _pixels.Height;

    private bool IsOnItsSide => _origin
        is SKEncodedOrigin.LeftTop
        or SKEncodedOrigin.RightTop
        or SKEncodedOrigin.RightBottom
        or SKEncodedOrigin.LeftBottom;

    /// <summary>Tells from the beginning of a file whether it claims to be a supported image.</summary>
    public static bool IsImage(ReadOnlySpan<byte> header) =>
        header.StartsWith((ReadOnlySpan<byte>)[0xFF, 0xD8, 0xFF])
        || header.StartsWith((ReadOnlySpan<byte>)[0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])
        || (header.Length >= HeaderLength && header.StartsWith("RIFF"u8) && header[8..].StartsWith("WEBP"u8));

    /// <summary>Returns null when the data is not a supported image.</summary>
    public static UploadedImage? Decode(Stream upload)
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

        // Without this, the pixels would be copied, which doubles the memory.
        bitmap.SetImmutable();
        return new UploadedImage(SKImage.FromBitmap(bitmap), codec.EncodedOrigin);
    }

    /// <summary>Draws it upright as WebP. It fills the given size, and what does not fit is cut off evenly.</summary>
    public MemoryStream Draw(int width, int height)
    {
        using var surface = SKSurface.Create(new SKImageInfo(width, height));
        var canvas = surface.Canvas;
        canvas.Clear(SKColors.Transparent);

        // Everything is centred, so the image can be turned around its centre.
        canvas.Translate(width / 2f, height / 2f);
        ApplyOrientation(canvas);
        canvas.Scale(Math.Max((float)width / Width, (float)height / Height));
        canvas.DrawImage(
            _pixels,
            -_pixels.Width / 2f,
            -_pixels.Height / 2f,
            new SKSamplingOptions(SKFilterMode.Linear, SKMipmapMode.Linear));

        using var result = surface.Snapshot();
        using var encoded = result.Encode(SKEncodedImageFormat.Webp, Quality);
        return new MemoryStream(encoded.ToArray(), writable: false);
    }

    public void Dispose() => _pixels.Dispose();

    private void ApplyOrientation(SKCanvas canvas)
    {
        var (mirror, degrees) = _origin switch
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
