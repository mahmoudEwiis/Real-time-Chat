using System.Net;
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

    private HttpClient CreateClient()
    {
        File.WriteAllText(Path.Combine(_webRoot.FullName, "index.html"), "<app-root>");
        File.WriteAllText(Path.Combine(_webRoot.FullName, "main-ABC.js"), "run()");

        return factory.WithWebHostBuilder(builder => builder.UseWebRoot(_webRoot.FullName)).CreateClient();
    }
}
