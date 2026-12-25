using System.Net;
using System.Net.Http.Json;
using RealTimeChat.Application.Users;
using RealTimeChat.IntegrationTests.Auth;
using RealTimeChat.IntegrationTests.Support;
using SkiaSharp;

namespace RealTimeChat.IntegrationTests.Users;

public class AvatarTests(DatabaseApiFactory factory)
{
    // An EXIF block whose only entry says "rotate 90 degrees clockwise to display".
    private static readonly byte[] RotatedExif =
    [
        0xFF, 0xE1, 0x00, 0x22, .. "Exif\0\0"u8,
        .. "MM"u8, 0x00, 0x2A, 0x00, 0x00, 0x00, 0x08,
        0x00, 0x01, 0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, 0x06, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    ];

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Avatar_is_cropped_and_publicly_cacheable()
    {
        using var client = await SignedInClient.CreateAsync(factory);

        var user = await UploadAsync(client, CreateImage(800, 300, SKEncodedImageFormat.Png));

        using var anonymous = factory.CreateClient();
        using var response = await anonymous.GetAsync(user.AvatarUrl, Token);
        Assert.Equal("image/webp", response.Content.Headers.ContentType?.MediaType);
        Assert.True(response.Headers.CacheControl?.Public);
        using var avatar = SKBitmap.Decode(await response.Content.ReadAsByteArrayAsync(Token));
        Assert.Equal((512, 512), (avatar.Width, avatar.Height));
    }

    [Fact]
    public async Task Photo_orientation_is_applied_and_metadata_removed()
    {
        using var client = await SignedInClient.CreateAsync(factory);
        var jpeg = CreateImage(400, 400, SKEncodedImageFormat.Jpeg);
        byte[] rotated = [.. jpeg[..2], .. RotatedExif, .. jpeg[2..]];

        var user = await UploadAsync(client, rotated);

        var bytes = await client.Http.GetByteArrayAsync(user.AvatarUrl, Token);
        Assert.Equal(-1, bytes.AsSpan().IndexOf("Exif"u8));
        using var avatar = SKBitmap.Decode(bytes);

        // The left half of the file is red; after turning it clockwise, red is at the top.
        Assert.True(avatar.GetPixel(256, 60).Red > 200);
        Assert.True(avatar.GetPixel(256, 450).Blue > 200);
    }

    [Fact]
    public async Task Replacing_and_removing_delete_the_old_file()
    {
        using var client = await SignedInClient.CreateAsync(factory);
        var first = await UploadAsync(client, CreateImage(50, 50, SKEncodedImageFormat.Png));
        var second = await UploadAsync(client, CreateImage(50, 50, SKEncodedImageFormat.Webp));

        Assert.Equal(HttpStatusCode.NotFound, await GetStatusAsync(client, first.AvatarUrl!));
        Assert.Equal(HttpStatusCode.OK, await GetStatusAsync(client, second.AvatarUrl!));

        using var removal = await client.Http.DeleteAsync("/api/users/me/avatar", Token);

        Assert.Null((await removal.Content.ReadFromJsonAsync<UserResponse>(Token))!.AvatarUrl);
        Assert.Equal(HttpStatusCode.NotFound, await GetStatusAsync(client, second.AvatarUrl!));
    }

    [Fact]
    public async Task Files_that_are_not_images_or_too_large_are_rejected()
    {
        using var client = await SignedInClient.CreateAsync(factory);

        using var script = await PutAsync(client, "<script>alert(1)</script>"u8.ToArray());
        using var large = await PutAsync(client, new byte[UserRules.AvatarMaxBytes + 1]);

        await ProblemAssert.HasCodeAsync(script, HttpStatusCode.BadRequest, "users.invalid_avatar");
        await ProblemAssert.HasCodeAsync(large, HttpStatusCode.BadRequest, "users.invalid_avatar");
    }

    private static byte[] CreateImage(int width, int height, SKEncodedImageFormat format)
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

    private static async Task<UserResponse> UploadAsync(SignedInClient client, byte[] image)
    {
        using var response = await PutAsync(client, image);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<UserResponse>(Token))!;
    }

    private static async Task<HttpResponseMessage> PutAsync(SignedInClient client, byte[] file)
    {
        using var form = new MultipartFormDataContent { { new ByteArrayContent(file), "file", "avatar" } };
        return await client.Http.PutAsync("/api/users/me/avatar", form, Token);
    }

    private static async Task<HttpStatusCode> GetStatusAsync(SignedInClient client, string url)
    {
        using var response = await client.Http.GetAsync(url, Token);
        return response.StatusCode;
    }
}
