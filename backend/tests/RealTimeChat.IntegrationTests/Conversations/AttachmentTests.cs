using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using RealTimeChat.Application.Common;
using RealTimeChat.Application.Conversations;
using RealTimeChat.Application.Storage;
using RealTimeChat.Domain.Conversations;
using RealTimeChat.Infrastructure.Conversations;
using RealTimeChat.Infrastructure.Persistence;
using RealTimeChat.IntegrationTests.Auth;
using RealTimeChat.IntegrationTests.RealTime;
using RealTimeChat.IntegrationTests.Support;
using SkiaSharp;
using static RealTimeChat.IntegrationTests.Conversations.ChatRequests;

namespace RealTimeChat.IntegrationTests.Conversations;

public class AttachmentTests(DatabaseApiFactory factory)
{
    private static readonly byte[] _page = "<script>alert(1)</script>"u8.ToArray();

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Attachments_are_sent_in_order_and_reach_everybody()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        await using var live = await LiveConnection.OpenAsync(factory, omar);
        var file = await UploadAsync(sara, _page, "صفحة.html");
        var photo = await UploadAsync(sara, TestImage.Create(40, 30, SKEncodedImageFormat.Png), "me.png");

        var sent = await SendAsync(sara, conversation.Id, [photo.Id, file.Id]);

        Assert.Equal(new AttachmentResponse(file.Id, AttachmentKind.File, "صفحة.html", _page.Length, null, null), file);
        Assert.Equal((AttachmentKind.Image, "me.webp", 40, 30), (photo.Kind, photo.FileName, photo.Width, photo.Height));
        Assert.Equal(("", MessageKind.Text), (sent.Body, sent.Kind));
        Assert.Equal([photo, file], sent.Attachments);
        Assert.Equivalent(sent, await live.NextMessageAsync(), strict: true);
        Assert.Equivalent(sent, Assert.Single((await ReadAsync(omar, conversation.Id)).Items), strict: true);
        var listed = Assert.Single((await ListAsync(omar)).Items);
        Assert.Equal((1, 2), (listed.UnreadCount, listed.LastMessage!.Attachments.Count));

        var reply = await ChatRequests.SendAsync(omar, conversation.Id, "Nice", replyToId: sent.Id);
        Assert.Equal(photo, reply.ReplyTo!.Attachment);
    }

    [Fact]
    public async Task Files_are_downloaded_and_never_shown_as_a_page()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        var file = await UploadAsync(sara, _page, "صفحة.html");

        using var response = await sara.Http.GetAsync(Url(file), Token);

        Assert.Equal(_page, await response.Content.ReadAsByteArrayAsync(Token));
        Assert.Equal("application/octet-stream", response.Content.Headers.ContentType?.MediaType);
        Assert.Equal("attachment", response.Content.Headers.ContentDisposition?.DispositionType);
        Assert.Equal("صفحة.html", response.Content.Headers.ContentDisposition?.FileNameStar);
        Assert.Equal("nosniff", Assert.Single(response.Headers.GetValues("X-Content-Type-Options")));
        Assert.True(response.Headers.CacheControl is { Private: true, NoCache: true });

        using var again = new HttpRequestMessage(HttpMethod.Get, Url(file));
        again.Headers.IfNoneMatch.Add(response.Headers.ETag!);
        using var unchanged = await sara.Http.SendAsync(again, Token);
        Assert.Equal(HttpStatusCode.NotModified, unchanged.StatusCode);

        using var part = new HttpRequestMessage(HttpMethod.Get, Url(file));
        part.Headers.Range = new RangeHeaderValue(1, 6);
        using var partial = await sara.Http.SendAsync(part, Token);
        Assert.Equal((HttpStatusCode.PartialContent, "script"),
            (partial.StatusCode, await partial.Content.ReadAsStringAsync(Token)));
    }

    [Fact]
    public async Task Photos_are_upright_smaller_and_without_metadata()
    {
        using var sara = await SignedInClient.CreateAsync(factory);

        var photo = await UploadAsync(sara, TestImage.CreateRotated(4096, 1024), "IMG_1.jpg");

        Assert.Equal((512, 2048), (photo.Width, photo.Height));
        using var response = await sara.Http.GetAsync(Url(photo), Token);
        var bytes = await response.Content.ReadAsByteArrayAsync(Token);
        Assert.Equal("image/webp", response.Content.Headers.ContentType?.MediaType);
        Assert.Equal("inline", response.Content.Headers.ContentDisposition?.DispositionType);
        Assert.Equal(photo.Size, bytes.Length);
        Assert.Equal(-1, bytes.AsSpan().IndexOf("Exif"u8));
        using var pixels = SKBitmap.Decode(bytes);
        Assert.Equal((512, 2048), (pixels.Width, pixels.Height));
        Assert.True(pixels.GetPixel(256, 100).Red > 200);
        Assert.True(pixels.GetPixel(256, 1950).Blue > 200);
    }

    [Fact]
    public async Task Only_people_who_see_the_message_can_download()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var mona = await SignedInClient.CreateAsync(factory);
        using var stranger = await SignedInClient.CreateAsync(factory);
        using var visitor = factory.CreateClient();
        var group = await CreateGroupAsync(sara, "Friends", omar);
        var file = await UploadAsync(sara, _page, "a.html");
        Assert.Equal(HttpStatusCode.NotFound, await GetStatusAsync(omar.Http, file));

        await SendAsync(sara, group.Id, [file.Id]);
        using var added = await sara.Http.PostAsJsonAsync(
            $"/api/groups/{group.Id}/members", new AddMembersRequest([mona.UserId], ShareHistory: false), Token);
        added.EnsureSuccessStatusCode();

        Assert.Equal(HttpStatusCode.OK, await GetStatusAsync(omar.Http, file));
        Assert.Equal(HttpStatusCode.NotFound, await GetStatusAsync(mona.Http, file));
        Assert.Equal(HttpStatusCode.NotFound, await GetStatusAsync(stranger.Http, file));
        Assert.Equal(HttpStatusCode.Unauthorized, await GetStatusAsync(visitor, file));

        using var removed = await sara.Http.DeleteAsync($"/api/groups/{group.Id}/members/{omar.UserId}", Token);
        removed.EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NotFound, await GetStatusAsync(omar.Http, file));
    }

    [Fact]
    public async Task Attachments_of_others_or_sent_ones_cannot_be_sent()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        var file = await UploadAsync(sara, _page, "a.html");

        using var byOther = await TrySendAsync(omar, conversation.Id, [file.Id]);
        var clientId = Guid.NewGuid();
        var sent = await SendAsync(sara, conversation.Id, [file.Id], clientId);
        var repeated = await SendAsync(sara, conversation.Id, [file.Id], clientId);
        using var different = await TrySendAsync(sara, conversation.Id, [], clientId, "Hello");
        using var twice = await TrySendAsync(sara, conversation.Id, [file.Id]);

        await ProblemAssert.HasCodeAsync(byOther, HttpStatusCode.NotFound, "attachments.not_found");
        Assert.Equivalent(sent, repeated, strict: true);
        await ProblemAssert.HasCodeAsync(different, HttpStatusCode.Conflict, "messages.client_id_reused");
        await ProblemAssert.HasCodeAsync(twice, HttpStatusCode.NotFound, "attachments.not_found");
    }

    [Fact]
    public async Task Simultaneous_messages_cannot_share_an_attachment()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var mona = await SignedInClient.CreateAsync(factory);
        var first = await OpenAsync(sara, omar);
        var second = await OpenAsync(sara, mona);
        var file = await UploadAsync(sara, _page, "a.html");

        var responses = await Task.WhenAll(
            TrySendAsync(sara, first.Id, [file.Id]), TrySendAsync(sara, second.Id, [file.Id]));

        Assert.Equivalent(
            new[] { HttpStatusCode.OK, HttpStatusCode.NotFound }, responses.Select(response => response.StatusCode));
        Array.ForEach(responses, response => response.Dispose());
    }

    [Fact]
    public async Task Invalid_messages_are_rejected()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        var id = Guid.NewGuid();

        using var empty = await TrySendAsync(sara, conversation.Id, []);
        using var duplicate = await TrySendAsync(sara, conversation.Id, [id, id]);
        using var tooMany = await TrySendAsync(
            sara, conversation.Id, [.. Enumerable.Range(0, 11).Select(_ => Guid.NewGuid())]);

        Assert.Equal(HttpStatusCode.BadRequest, empty.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, duplicate.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, tooMany.StatusCode);
    }

    [Fact]
    public async Task Invalid_files_are_rejected()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        var image = TestImage.Create(40, 30, SKEncodedImageFormat.Png);

        using var empty = await TryUploadAsync(sara, [], "a.txt");
        using var large = await TryUploadAsync(sara, new byte[Attachment.MaxBytes + 1], "a.bin");
        using var damaged = await TryUploadAsync(sara, image[..20], "a.png");

        await ProblemAssert.HasCodeAsync(empty, HttpStatusCode.BadRequest, "attachments.invalid_file");
        await ProblemAssert.HasCodeAsync(large, HttpStatusCode.BadRequest, "attachments.invalid_file");
        await ProblemAssert.HasCodeAsync(damaged, HttpStatusCode.BadRequest, "attachments.invalid_image");
    }

    [Fact]
    public async Task Deleting_a_message_deletes_its_files()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        var file = await UploadAsync(sara, _page, "a.html");
        var sent = await SendAsync(sara, conversation.Id, [file.Id]);
        var reply = await ChatRequests.SendAsync(omar, conversation.Id, "Oh", replyToId: sent.Id);
        Assert.NotNull(reply.ReplyTo!.Attachment);

        using var deleted = await sara.Http.DeleteAsync(
            $"/api/conversations/{conversation.Id}/messages/{sent.Id}", Token);

        deleted.EnsureSuccessStatusCode();
        Assert.Empty((await deleted.Content.ReadFromJsonAsync<MessageResponse>(Token))!.Attachments);
        Assert.Null((await ReadAsync(omar, conversation.Id)).Items[0].ReplyTo!.Attachment);
        Assert.Equal(HttpStatusCode.NotFound, await GetStatusAsync(sara.Http, file));
        Assert.Equal((false, false), await ExistsAsync(file.Id));
    }

    [Fact]
    public async Task Only_old_uploads_that_were_never_sent_are_cleaned_up()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        var recent = await UploadAsync(sara, _page, "recent.html");
        var forgotten = await UploadAsync(sara, _page, "forgotten.html");
        var sent = await UploadAsync(sara, _page, "sent.html");
        await SendAsync(sara, conversation.Id, [sent.Id]);

        await using (var scope = factory.Services.CreateAsyncScope())
        {
            var longAgo = DateTimeOffset.UtcNow.AddDays(-2);
            await scope.ServiceProvider.GetRequiredService<ApplicationDbContext>().Attachments
                .Where(attachment => attachment.Id == forgotten.Id || attachment.Id == sent.Id)
                .ExecuteUpdateAsync(item => item.SetProperty(attachment => attachment.UploadedAt, longAgo), Token);
            await scope.ServiceProvider.GetRequiredService<AttachmentCleaner>().DeleteAbandonedAsync(Token);
        }

        Assert.Equal((true, true), await ExistsAsync(recent.Id));
        Assert.Equal((false, false), await ExistsAsync(forgotten.Id));
        Assert.Equal((true, true), await ExistsAsync(sent.Id));
    }

    private static string Url(AttachmentResponse attachment) => $"/api/attachments/{attachment.Id}";

    private static async Task<HttpResponseMessage> TryUploadAsync(SignedInClient client, byte[] content, string name)
    {
        using var form = new MultipartFormDataContent { { new ByteArrayContent(content), "file", name } };
        return await client.Http.PostAsync("/api/attachments", form, Token);
    }

    private static async Task<AttachmentResponse> UploadAsync(SignedInClient client, byte[] content, string name)
    {
        using var response = await TryUploadAsync(client, content, name);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<AttachmentResponse>(Token))!;
    }

    private static Task<HttpResponseMessage> TrySendAsync(
        SignedInClient client,
        Guid conversationId,
        IReadOnlyList<Guid> attachmentIds,
        Guid? clientId = null,
        string body = "") =>
        client.Http.PutAsJsonAsync(
            $"/api/conversations/{conversationId}/messages/{clientId ?? Guid.NewGuid()}",
            new SendMessageRequest(body, AttachmentIds: attachmentIds),
            Token);

    private static async Task<MessageResponse> SendAsync(
        SignedInClient client,
        Guid conversationId,
        IReadOnlyList<Guid> attachmentIds,
        Guid? clientId = null)
    {
        using var response = await TrySendAsync(client, conversationId, attachmentIds, clientId);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<MessageResponse>(Token))!;
    }

    private static async Task<CursorPage<MessageResponse>> ReadAsync(SignedInClient client, Guid conversationId) =>
        (await client.Http.GetFromJsonAsync<CursorPage<MessageResponse>>(
            $"/api/conversations/{conversationId}/messages", Token))!;

    private static async Task<HttpStatusCode> GetStatusAsync(HttpClient client, AttachmentResponse attachment)
    {
        using var response = await client.GetAsync(Url(attachment), Token);
        return response.StatusCode;
    }

    private async Task<(bool Row, bool File)> ExistsAsync(Guid id)
    {
        await using var scope = factory.Services.CreateAsyncScope();
        await using var file = await scope.ServiceProvider.GetRequiredService<IFileStorage>()
            .OpenReadAsync(AttachmentCleaner.GetKey(id), Token);
        return (
            await scope.ServiceProvider.GetRequiredService<ApplicationDbContext>().Attachments
                .AnyAsync(attachment => attachment.Id == id, Token),
            file is not null);
    }
}
