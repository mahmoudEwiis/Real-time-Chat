using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using RealTimeChat.Application.Authentication;
using RealTimeChat.IntegrationTests.Support;

namespace RealTimeChat.IntegrationTests.Auth;

public class LoginTests(DatabaseApiFactory factory)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task User_can_sign_in_with_user_name_or_email()
    {
        using var client = factory.CreateClient();
        var user = await TestUser.RegisterAsync(client);

        foreach (var login in new[] { user.UserName, user.Email.ToUpperInvariant() })
        {
            using var response = await LoginAsync(client, login, TestUser.Password);

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            var body = await response.Content.ReadFromJsonAsync<LoginResponse>(Token);
            using var secured = new HttpRequestMessage(HttpMethod.Get, "/test/secured");
            secured.Headers.Authorization = new AuthenticationHeaderValue("Bearer", body!.AccessToken);
            using var identity = await client.SendAsync(secured, Token);
            Assert.Equal(user.UserName, await identity.Content.ReadAsStringAsync(Token));
        }
    }

    [Fact]
    public async Task Wrong_password_and_unknown_user_look_the_same()
    {
        using var client = factory.CreateClient();
        var user = await TestUser.RegisterAsync(client);

        using var wrongPassword = await LoginAsync(client, user.UserName, "wrong password");
        using var unknownUser = await LoginAsync(client, "nobody_here", "wrong password");

        await ProblemAssert.HasCodeAsync(wrongPassword, HttpStatusCode.Unauthorized, "auth.invalid_credentials");
        await ProblemAssert.HasCodeAsync(unknownUser, HttpStatusCode.Unauthorized, "auth.invalid_credentials");
    }

    [Fact]
    public async Task Repeated_failures_lock_the_account_even_for_the_right_password()
    {
        using var client = factory.CreateClient();
        var user = await TestUser.RegisterAsync(client);

        for (var attempt = 0; attempt < 5; attempt++)
        {
            using var failed = await LoginAsync(client, user.UserName, "wrong password");
            Assert.Equal(HttpStatusCode.Unauthorized, failed.StatusCode);
        }

        using var response = await LoginAsync(client, user.UserName, TestUser.Password);

        await ProblemAssert.HasCodeAsync(response, HttpStatusCode.Forbidden, "auth.locked_out");
    }

    private static Task<HttpResponseMessage> LoginAsync(HttpClient client, string login, string password) =>
        client.PostAsJsonAsync("/api/auth/login", new LoginRequest(login, password), Token);
}
