using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.IdentityModel.JsonWebTokens;
using RealTimeChat.Application.Authentication;

namespace RealTimeChat.IntegrationTests.Auth;

/// <summary>A browser-like client: it keeps cookies and sends its access token with every request.</summary>
internal sealed class SignedInClient : IDisposable
{
    private SignedInClient(HttpClient http, RegisterRequest user) => (Http, User) = (http, user);

    public HttpClient Http { get; }

    public RegisterRequest User { get; }

    public Guid UserId => ReadId(JwtRegisteredClaimNames.Sub);

    public Guid SessionId => ReadId(JwtRegisteredClaimNames.Sid);

    public static async Task<SignedInClient> CreateAsync(
        WebApplicationFactory<Program> factory, RegisterRequest? existingUser = null)
    {
        var http = factory.CreateClient();
        var user = existingUser ?? await TestUser.RegisterAsync(http);

        using var response = await http.PostAsJsonAsync(
            "/api/auth/login",
            new LoginRequest(user.UserName, TestUser.Password),
            TestContext.Current.CancellationToken);
        var client = new SignedInClient(http, user);
        await client.UseTokenAsync(response);
        return client;
    }

    public Task<HttpResponseMessage> RefreshAsync() =>
        Http.PostAsync("/api/auth/refresh", content: null, TestContext.Current.CancellationToken);

    public async Task<LoginResponse> UseTokenAsync(HttpResponseMessage response)
    {
        response.EnsureSuccessStatusCode();
        var body = await response.Content.ReadFromJsonAsync<LoginResponse>(TestContext.Current.CancellationToken);
        Http.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", body!.AccessToken);
        return body;
    }

    private Guid ReadId(string claim) => Guid.Parse(
        new JsonWebToken(Http.DefaultRequestHeaders.Authorization!.Parameter).GetClaim(claim).Value);

    public void Dispose() => Http.Dispose();
}
