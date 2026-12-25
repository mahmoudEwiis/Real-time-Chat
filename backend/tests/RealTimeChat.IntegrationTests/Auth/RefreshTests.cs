using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using RealTimeChat.Application.Authentication;
using RealTimeChat.IntegrationTests.Support;

namespace RealTimeChat.IntegrationTests.Auth;

public class RefreshTests(DatabaseApiFactory factory)
{
    private const string InvalidToken = "auth.invalid_refresh_token";

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Cookie_is_protected_and_the_token_is_not_in_the_body()
    {
        using var client = CreateClient();

        using var response = await SignInAsync(client);

        var cookie = Assert.Single(response.Headers.GetValues("Set-Cookie"));
        Assert.Contains("httponly", cookie, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("secure", cookie, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("samesite=strict", cookie, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("path=/api/auth", cookie, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain(ReadCookie(response), await response.Content.ReadAsStringAsync(Token), StringComparison.Ordinal);
    }

    [Fact]
    public async Task Refresh_returns_a_new_access_token_and_a_new_cookie()
    {
        using var client = CreateClient();
        using var login = await SignInAsync(client);

        using var response = await RefreshAsync(client, ReadCookie(login));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.NotEqual(ReadCookie(login), ReadCookie(response));
        Assert.NotNull(await response.Content.ReadFromJsonAsync<LoginResponse>(Token));
    }

    [Fact]
    public async Task Reusing_an_old_token_ends_the_session_for_everyone_holding_it()
    {
        using var client = CreateClient();
        using var login = await SignInAsync(client);
        using var second = await RefreshAsync(client, ReadCookie(login));
        using var third = await RefreshAsync(client, ReadCookie(second));

        using var reuse = await RefreshAsync(client, ReadCookie(login));
        using var current = await RefreshAsync(client, ReadCookie(third));

        await ProblemAssert.HasCodeAsync(reuse, HttpStatusCode.Unauthorized, InvalidToken);
        await ProblemAssert.HasCodeAsync(current, HttpStatusCode.Unauthorized, InvalidToken);
    }

    [Fact]
    public async Task Simultaneous_refreshes_have_one_winner_and_keep_the_session()
    {
        using var client = CreateClient();
        using var login = await SignInAsync(client);

        var responses = await Task.WhenAll(
            Enumerable.Range(0, 5).Select(_ => RefreshAsync(client, ReadCookie(login))));

        var winner = Assert.Single(responses, response => response.StatusCode == HttpStatusCode.OK);
        Assert.Equal(4, responses.Count(response => response.StatusCode == HttpStatusCode.Conflict));
        using var next = await RefreshAsync(client, ReadCookie(winner));
        Assert.Equal(HttpStatusCode.OK, next.StatusCode);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("garbage")]
    [InlineData("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA")]
    public async Task Missing_or_unknown_token_is_rejected(string? cookie)
    {
        using var client = CreateClient();

        using var response = await RefreshAsync(client, cookie);

        await ProblemAssert.HasCodeAsync(response, HttpStatusCode.Unauthorized, InvalidToken);
    }

    // Cookies are handled by hand here to control exactly which token is sent.
    private HttpClient CreateClient() => factory.CreateClient(new WebApplicationFactoryClientOptions
    {
        BaseAddress = factory.ClientOptions.BaseAddress,
        HandleCookies = false,
    });

    private static async Task<HttpResponseMessage> SignInAsync(HttpClient client)
    {
        var user = await TestUser.RegisterAsync(client);
        var response = await client.PostAsJsonAsync(
            "/api/auth/login", new LoginRequest(user.UserName, TestUser.Password), Token);
        return response.EnsureSuccessStatusCode();
    }

    private static async Task<HttpResponseMessage> RefreshAsync(HttpClient client, string? cookie)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/auth/refresh");
        if (cookie is not null)
        {
            request.Headers.Add("Cookie", $"refresh_token={cookie}");
        }

        return await client.SendAsync(request, Token);
    }

    private static string ReadCookie(HttpResponseMessage response) =>
        response.Headers.GetValues("Set-Cookie").Single().Split(';')[0]["refresh_token=".Length..];
}
