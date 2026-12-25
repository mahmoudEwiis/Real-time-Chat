using System.Net;
using System.Net.Http.Json;
using RealTimeChat.IntegrationTests.Auth;
using RealTimeChat.IntegrationTests.Support;

namespace RealTimeChat.IntegrationTests;

public class UserRateLimitingTests(DatabaseApiFactory factory)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    // Invalid requests count as well, and do not depend on other data.
    [Theory]
    [InlineData("RequestsPerMinute", "GET", "/api/users/me")]
    [InlineData("SearchesPerMinute", "GET", "/api/users?query=mona")]
    [InlineData("SearchesPerMinute", "GET", "/api/messages?query=mona")]
    [InlineData("MessagesPerMinute", "PUT", "/api/conversations/{0}/messages/{0}")]
    [InlineData("ConversationChangesPerMinute", "PUT", "/api/conversations/direct/{0}")]
    [InlineData("ConversationChangesPerMinute", "POST", "/api/groups")]
    [InlineData("ConversationChangesPerMinute", "POST", "/api/groups/{0}/members")]
    [InlineData("AttachmentsPerMinute", "POST", "/api/attachments")]
    [InlineData("UploadsPerMinute", "PUT", "/api/users/me/avatar")]
    [InlineData("ReportsPerMinute", "PUT", "/api/reports/users/{0}")]
    public async Task Each_user_has_their_own_limit(string limit, string method, string path)
    {
        await using var host = factory.WithWebHostBuilder(
            builder => builder.UseSetting($"RateLimiting:{limit}", "2"));
        using var sara = await SignedInClient.CreateAsync(host);
        using var omar = await SignedInClient.CreateAsync(host);

        await SendAsync(sara);
        await SendAsync(sara);
        using var limited = await SendAsync(sara);
        using var other = await SendAsync(omar);

        await ProblemAssert.HasCodeAsync(limited, HttpStatusCode.TooManyRequests, "rate_limited");
        Assert.NotNull(limited.Headers.RetryAfter);
        Assert.NotEqual(HttpStatusCode.TooManyRequests, other.StatusCode);

        async Task<HttpResponseMessage> SendAsync(SignedInClient client)
        {
            using var request = new HttpRequestMessage(new HttpMethod(method), string.Format(null, path, Guid.NewGuid()));
            if (method != "GET")
            {
                // The upload is only found with a form, like the one a browser sends.
                request.Content = limit is "UploadsPerMinute" or "AttachmentsPerMinute"
                    ? new MultipartFormDataContent { { new ByteArrayContent([1]), "file", "photo.png" } }
                    : JsonContent.Create(new { });
            }

            return await client.Http.SendAsync(request, Token);
        }
    }
}
