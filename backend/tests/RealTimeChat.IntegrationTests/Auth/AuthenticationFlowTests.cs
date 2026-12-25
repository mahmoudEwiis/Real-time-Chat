using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using RealTimeChat.Infrastructure.Persistence;
using RealTimeChat.IntegrationTests.Support;

namespace RealTimeChat.IntegrationTests.Auth;

/// <summary>Covers behaviour that spans several endpoints or that only the database can show.</summary>
public class AuthenticationFlowTests(DatabaseApiFactory factory)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Browser_can_sign_in_refresh_repeatedly_and_sign_out()
    {
        using var client = await SignedInClient.CreateAsync(factory);

        for (var i = 0; i < 3; i++)
        {
            using var refresh = await client.RefreshAsync();
            await client.UseTokenAsync(refresh);
            Assert.Equal(client.User.UserName, await client.Http.GetStringAsync("/test/secured", Token));
        }

        using var logout = await client.Http.PostAsync("/api/auth/logout", content: null, Token);
        using var afterLogout = await client.RefreshAsync();
        Assert.Equal(HttpStatusCode.Unauthorized, afterLogout.StatusCode);
    }

    [Fact]
    public async Task Credentials_are_only_stored_as_hashes()
    {
        using var client = factory.CreateClient();
        var user = await TestUser.RegisterAsync(client);
        using var login = await client.PostAsync(
            "/api/auth/login",
            JsonContent.Create(new { login = user.UserName, password = TestUser.Password }),
            Token);
        var refreshToken = login.Headers.GetValues("Set-Cookie").Single().Split(';')[0]["refresh_token=".Length..];

        await using var scope = factory.Services.CreateAsyncScope();
        var database = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var account = await database.Users.SingleAsync(row => row.UserName == user.UserName, Token);
        var session = await database.UserSessions.SingleAsync(row => row.UserId == account.Id, Token);

        Assert.DoesNotContain(TestUser.Password, account.PasswordHash!, StringComparison.Ordinal);
        Assert.NotEqual(refreshToken, session.TokenHash);
        Assert.Equal(64, session.TokenHash.Length);
    }

    [Fact]
    public async Task Expired_session_cannot_be_refreshed()
    {
        using var client = await SignedInClient.CreateAsync(factory);
        await using (var scope = factory.Services.CreateAsyncScope())
        {
            var database = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var userId = await database.Users
                .Where(row => row.UserName == client.User.UserName)
                .Select(row => row.Id)
                .SingleAsync(Token);
            await database.UserSessions
                .Where(session => session.UserId == userId)
                .ExecuteUpdateAsync(
                    update => update.SetProperty(session => session.ExpiresAt, DateTimeOffset.UtcNow.AddMinutes(-1)), Token);
        }

        using var response = await client.RefreshAsync();

        await ProblemAssert.HasCodeAsync(response, HttpStatusCode.Unauthorized, "auth.invalid_refresh_token");
    }

    [Fact]
    public async Task Readiness_succeeds_when_the_database_is_available()
    {
        using var client = factory.CreateClient();

        using var response = await client.GetAsync("/health/ready", Token);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }
}
