using System.Net;
using System.Security.Cryptography;
using Microsoft.AspNetCore.Hosting;

namespace RealTimeChat.IntegrationTests;

public sealed class ClientAppTests(ApiFactory factory) : IClassFixture<ApiFactory>, IDisposable
{
    private readonly DirectoryInfo _webRoot = Directory.CreateTempSubdirectory("realtimechat-web-");

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Theory]
    [InlineData("/")]
    [InlineData("/chats/0199")]
    public async Task Pages_get_the_application_and_ask_for_it_again(string path)
    {
        using var client = CreateClient();

        using var response = await client.GetAsync(path, Token);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("text/html", response.Content.Headers.ContentType?.MediaType);
        Assert.Equal("<app-root>", await response.Content.ReadAsStringAsync(Token));
        Assert.True(response.Headers.CacheControl?.NoCache);
    }

    [Fact]
    public async Task Scripts_are_kept_because_their_names_change()
    {
        using var client = CreateClient();

        using var response = await client.GetAsync("/main-ABC.js", Token);

        Assert.Equal("run()", await response.Content.ReadAsStringAsync(Token));
        Assert.Equal(TimeSpan.FromDays(365), response.Headers.CacheControl?.MaxAge);
    }

    [Theory]
    [InlineData("/")]
    [InlineData("/index.html")]
    public async Task Only_the_scripts_of_the_page_may_run(string path)
    {
        // This one has a hash that everybody can calculate, with line breaks as browsers see them.
        using var client = CreateClient("<script>\r\nrun()\r\n</script><script src=\"main-ABC.js\"></script>");

        using var response = await client.GetAsync(path, Token);

        var hash = Convert.ToBase64String(SHA256.HashData("\nrun()\n"u8));
        var policy = Assert.Single(response.Headers.GetValues("Content-Security-Policy"));
        Assert.Contains($"; script-src 'self' 'sha256-{hash}'; ", policy, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("GET", "/api/unknown")]
    [InlineData("GET", "/hubs/unknown")]
    [InlineData("GET", "/openapi/v1.json")]
    [InlineData("GET", "/main-OLD.js")]
    [InlineData("POST", "/chats")]
    public async Task Other_unknown_addresses_are_not_found(string method, string path)
    {
        using var client = CreateClient();
        using var request = new HttpRequestMessage(new HttpMethod(method), path);

        using var response = await client.SendAsync(request, Token);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    public void Dispose() => _webRoot.Delete(recursive: true);

    private HttpClient CreateClient(string page = "<app-root>")
    {
        File.WriteAllText(Path.Combine(_webRoot.FullName, "index.html"), page);
        File.WriteAllText(Path.Combine(_webRoot.FullName, "main-ABC.js"), "run()");

        return factory.WithWebHostBuilder(builder => builder.UseWebRoot(_webRoot.FullName)).CreateClient();
    }
}
