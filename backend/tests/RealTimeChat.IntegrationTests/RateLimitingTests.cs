using System.Net;
using System.Net.Http.Json;
using RealTimeChat.Api.RateLimiting;
using RealTimeChat.IntegrationTests.Support;

namespace RealTimeChat.IntegrationTests;

public class RateLimitingTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Credential_attempts_are_limited_across_login_and_registration()
    {
        await using var host = factory.WithWebHostBuilder(
            builder => builder.UseSetting("RateLimiting:CredentialsPerMinute", "2"));
        using var client = host.CreateClient();

        // Empty requests fail validation, so this test needs no database.
        using var login = await client.PostAsJsonAsync("/api/auth/login", new { login = "", password = "" }, Token);
        using var register = await client.PostAsJsonAsync("/api/auth/register", new { userName = "" }, Token);
        using var limited = await client.PostAsJsonAsync("/api/auth/login", new { login = "", password = "" }, Token);
        using var logout = await client.PostAsync("/api/auth/logout", content: null, Token);

        Assert.Equal(HttpStatusCode.BadRequest, login.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, register.StatusCode);
        await ProblemAssert.HasCodeAsync(limited, HttpStatusCode.TooManyRequests, "rate_limited");
        Assert.InRange(limited.Headers.RetryAfter!.Delta!.Value.TotalSeconds, 1, 60);
        Assert.Equal(HttpStatusCode.NoContent, logout.StatusCode);
    }

    [Theory]
    [InlineData("Client-Address", HttpStatusCode.BadRequest)]
    [InlineData("", HttpStatusCode.TooManyRequests)]
    public async Task Clients_behind_a_proxy_only_have_their_own_limits_when_its_header_is_known(
        string header, HttpStatusCode expected)
    {
        await using var host = factory.WithWebHostBuilder(builder => builder
            .UseSetting("RateLimiting:CredentialsPerMinute", "1")
            .UseSetting("ReverseProxy:ClientAddressHeader", header));
        using var client = host.CreateClient();

        using var first = await LoginFromAsync(client, "203.0.113.7");
        using var second = await LoginFromAsync(client, "203.0.113.8");

        Assert.Equal(HttpStatusCode.BadRequest, first.StatusCode);
        Assert.Equal(expected, second.StatusCode);
    }

    [Theory]
    [InlineData("203.0.113.7", "::ffff:203.0.113.7", true)]
    [InlineData("203.0.113.7", "203.0.113.8", false)]
    [InlineData("2001:db8:1:2::1", "2001:db8:1:2:ffff::9", true)]
    [InlineData("2001:db8:1:2::1", "2001:db8:1:3::1", false)]
    public void Addresses_of_the_same_client_share_a_limit(string first, string second, bool same)
    {
        var firstKey = RateLimitingExtensions.GetClientKey(IPAddress.Parse(first));
        var secondKey = RateLimitingExtensions.GetClientKey(IPAddress.Parse(second));

        Assert.Equal(same, firstKey == secondKey);
    }

    private static async Task<HttpResponseMessage> LoginFromAsync(HttpClient client, string address)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/auth/login")
        {
            Content = JsonContent.Create(new { login = "", password = "" }),
            Headers = { { "Client-Address", address } },
        };

        return await client.SendAsync(request, Token);
    }
}
