using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using RealTimeChat.Application.Conversations;
using RealTimeChat.Application.Users;
using RealTimeChat.Domain.Conversations;
using RealTimeChat.Infrastructure.Conversations;
using RealTimeChat.Infrastructure.Persistence;
using RealTimeChat.IntegrationTests.Auth;
using RealTimeChat.IntegrationTests.Support;
using SkiaSharp;
using static RealTimeChat.IntegrationTests.Conversations.ChatRequests;

namespace RealTimeChat.IntegrationTests;

public sealed class DatabaseFileStorageTests(DatabaseApiFactory factory) : IDisposable
{
    private readonly WebApplicationFactory<Program> _host =
        factory.WithWebHostBuilder(builder => builder.UseSetting("Storage:Provider", "Database"));

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Largest_file_is_read_completely_and_in_parts()
    {
        using var sara = await SignedInClient.CreateAsync(_host);
        var content = RandomNumberGenerator.GetBytes(Attachment.MaxBytes);

        var file = await UploadAsync(sara, content);

        Assert.Equal(content, await sara.Http.GetByteArrayAsync(Url(file), Token));
        // Around the point where one part ends and the next one starts.
        const int From = (1024 * 1024) - 3;
        using var request = new HttpRequestMessage(HttpMethod.Get, Url(file));
        request.Headers.Range = new RangeHeaderValue(From, From + 9);
        using var response = await sara.Http.SendAsync(request, Token);
        Assert.Equal(HttpStatusCode.PartialContent, response.StatusCode);
        Assert.Equal(content[From..(From + 10)], await response.Content.ReadAsByteArrayAsync(Token));
    }

    [Fact]
    public async Task File_disappears_together_with_its_message()
    {
        using var sara = await SignedInClient.CreateAsync(_host);
        using var omar = await SignedInClient.CreateAsync(_host);
        var conversation = await OpenAsync(sara, omar);
        var file = await UploadAsync(sara, [1, 2, 3]);
        using var sent = await sara.Http.PutAsJsonAsync(
            $"/api/conversations/{conversation.Id}/messages/{Guid.NewGuid()}",
            new SendMessageRequest(string.Empty, AttachmentIds: [file.Id]),
            Token);
        var message = (await sent.Content.ReadFromJsonAsync<MessageResponse>(Token))!;
        Assert.Equal([1, 2, 3], await omar.Http.GetByteArrayAsync(Url(file), Token));
        Assert.True(await IsStoredAsync(AttachmentCleaner.GetKey(file.Id)));

        using var deletion = await sara.Http.DeleteAsync(
            $"/api/conversations/{conversation.Id}/messages/{message.Id}", Token);

        deletion.EnsureSuccessStatusCode();
        Assert.False(await IsStoredAsync(AttachmentCleaner.GetKey(file.Id)));
    }

    [Fact]
    public async Task Avatar_can_be_set_and_removed()
    {
        using var sara = await SignedInClient.CreateAsync(_host);
        using var form = new MultipartFormDataContent
        {
            { new ByteArrayContent(TestImage.Create(50, 50, SKEncodedImageFormat.Png)), "file", "me.png" },
        };

        using var response = await sara.Http.PutAsync("/api/users/me/avatar", form, Token);

        var url = (await response.Content.ReadFromJsonAsync<UserResponse>(Token))!.AvatarUrl;
        using var avatar = SKBitmap.Decode(await sara.Http.GetByteArrayAsync(url, Token));
        Assert.Equal(512, avatar.Width);

        using var removal = await sara.Http.DeleteAsync("/api/users/me/avatar", Token);
        using var missing = await sara.Http.GetAsync(url, Token);
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);
    }

    [Fact]
    public async Task File_is_refused_when_there_is_no_space()
    {
        await using var host = _host.WithWebHostBuilder(
            builder => builder.UseSetting("Storage:DatabaseLimitMegabytes", "1"));
        using var sara = await SignedInClient.CreateAsync(host);
        using var form = new MultipartFormDataContent
        {
            { new ByteArrayContent(new byte[(1024 * 1024) + 1]), "file", "data.bin" },
        };

        using var response = await sara.Http.PostAsync("/api/attachments", form, Token);

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Contains("storage.full", await response.Content.ReadAsStringAsync(Token), StringComparison.Ordinal);
    }

    public void Dispose() => _host.Dispose();

    private static string Url(AttachmentResponse attachment) => $"/api/attachments/{attachment.Id}";

    private static async Task<AttachmentResponse> UploadAsync(SignedInClient client, byte[] content)
    {
        using var form = new MultipartFormDataContent { { new ByteArrayContent(content), "file", "data.bin" } };
        using var response = await client.Http.PostAsync("/api/attachments", form, Token);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<AttachmentResponse>(Token))!;
    }

    private async Task<bool> IsStoredAsync(string key)
    {
        await using var scope = _host.Services.CreateAsyncScope();
        return await scope.ServiceProvider.GetRequiredService<ApplicationDbContext>().Database
            .SqlQuery<bool>($"""SELECT EXISTS (SELECT FROM stored_files WHERE key = {key}) AS "Value" """)
            .SingleAsync(Token);
    }
}
