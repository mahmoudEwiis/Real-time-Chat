using System.Net;
using Microsoft.AspNetCore.Hosting;
using RealTimeChat.IntegrationTests.Auth;

namespace RealTimeChat.IntegrationTests;

public class SecurityHeaderTests(DatabaseApiFactory factory)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Theory]
    [InlineData("/health/live", HttpStatusCode.OK)]
    [InlineData("/api/users/me", HttpStatusCode.Unauthorized)]
    [InlineData("/unknown", HttpStatusCode.NotFound)]
    [InlineData("/test/throws", HttpStatusCode.InternalServerError)]
    public async Task Every_answer_has_the_headers(string path, HttpStatusCode expected)
    {
        using var client = factory.CreateClient();

        using var response = await client.GetAsync(path, Token);

        Assert.Equal(expected, response.StatusCode);
        Assert.Equal("nosniff", Read(response, "X-Content-Type-Options"));
        Assert.Equal("DENY", Read(response, "X-Frame-Options"));
        Assert.Equal("same-origin", Read(response, "Referrer-Policy"));
        Assert.Contains("frame-ancestors 'none'", Read(response, "Content-Security-Policy"), StringComparison.Ordinal);
        Assert.Contains("max-age", Read(response, "Strict-Transport-Security"), StringComparison.Ordinal);
    }

    [Fact]
    public async Task Personal_data_is_not_kept_by_the_browser()
    {
        using var sara = await SignedInClient.CreateAsync(factory);

        using var response = await sara.Http.GetAsync("/api/users/me", Token);

        Assert.True(response.Headers.CacheControl?.NoStore);
    }

    [Fact]
    public async Task Development_tools_are_not_restricted()
    {
        await using var host = factory.WithWebHostBuilder(builder => builder.UseEnvironment("Development"));
        using var client = host.CreateClient();

        using var response = await client.GetAsync("/health/live", Token);

        Assert.False(response.Headers.Contains("Content-Security-Policy"));
        Assert.False(response.Headers.Contains("Strict-Transport-Security"));
        Assert.Equal("nosniff", Read(response, "X-Content-Type-Options"));
    }

    private static string Read(HttpResponseMessage response, string name) =>
        Assert.Single(response.Headers.GetValues(name));
}
