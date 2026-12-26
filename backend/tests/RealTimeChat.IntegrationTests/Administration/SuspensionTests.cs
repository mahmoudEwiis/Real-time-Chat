using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.DependencyInjection;
using RealTimeChat.Application.Authentication;
using RealTimeChat.Domain.Authentication;
using RealTimeChat.Infrastructure.Identity;
using RealTimeChat.Infrastructure.Persistence;
using RealTimeChat.IntegrationTests.Auth;
using RealTimeChat.IntegrationTests.RealTime;
using RealTimeChat.IntegrationTests.Support;

namespace RealTimeChat.IntegrationTests.Administration;

public class SuspensionTests(DatabaseApiFactory factory)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Suspended_user_is_signed_out_everywhere_and_cannot_come_back()
    {
        using var admin = await Administrators.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        await using var live = await LiveConnection.OpenAsync(factory, omar);

        await SuspendAsync(admin, omar.UserId);

        await live.WaitUntilClosedAsync();
        using var request = await omar.Http.GetAsync("/api/users/me", Token);
        using var refresh = await omar.RefreshAsync();
        using var login = await LoginAsync(omar, TestUser.Password);
        using var wrongPassword = await LoginAsync(omar, "not the password");
        Assert.Equal(HttpStatusCode.Unauthorized, request.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, refresh.StatusCode);
        await ProblemAssert.HasCodeAsync(login, HttpStatusCode.Forbidden, "auth.suspended");
        await ProblemAssert.HasCodeAsync(wrongPassword, HttpStatusCode.Unauthorized, "auth.invalid_credentials");
    }

    [Fact]
    public async Task User_can_sign_in_after_the_suspension()
    {
        using var admin = await Administrators.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        await SuspendAsync(admin, omar.UserId);
        await SuspendAsync(admin, omar.UserId);

        using var ended = await admin.Http.DeleteAsync(Url(omar.UserId), Token);

        Assert.Equal(HttpStatusCode.NoContent, ended.StatusCode);
        using var again = await SignedInClient.CreateAsync(factory, omar.User);
        using var response = await again.Http.GetAsync("/api/users/me", Token);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task Login_at_the_same_time_does_not_undo_the_suspension()
    {
        using var admin = await Administrators.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        await using var scope = factory.Services.CreateAsyncScope();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        // Like a login that has read the user, and saves it only after the suspension.
        var user = await users.FindByIdAsync(omar.UserId.ToString());

        await SuspendAsync(admin, omar.UserId);
        var saved = await users.AccessFailedAsync(user!);

        Assert.False(saved.Succeeded);
        using var login = await LoginAsync(omar, TestUser.Password);
        await ProblemAssert.HasCodeAsync(login, HttpStatusCode.Forbidden, "auth.suspended");
    }

    [Fact]
    public async Task Session_that_starts_during_the_suspension_does_not_work()
    {
        using var admin = await Administrators.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        await SuspendAsync(admin, omar.UserId);
        var sessionId = Guid.CreateVersion7();
        await using var scope = factory.Services.CreateAsyncScope();
        var database = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        database.UserSessions.Add(UserSession.Start(
            sessionId, omar.UserId, new string('A', 64), userAgent: null, DateTimeOffset.UtcNow, TimeSpan.FromDays(1)));
        await database.SaveChangesAsync(Token);

        var sessions = scope.ServiceProvider.GetRequiredService<ISessionService>();

        Assert.False(await sessions.IsActiveAsync(omar.UserId, sessionId, Token));
    }

    [Fact]
    public async Task Administrators_and_unknown_users_cannot_be_suspended()
    {
        using var admin = await Administrators.CreateAsync(factory);
        using var other = await Administrators.CreateAsync(factory);

        foreach (var id in new[] { admin.UserId, other.UserId })
        {
            using var response = await admin.Http.PutAsync(Url(id), content: null, Token);
            await ProblemAssert.HasCodeAsync(
                response, HttpStatusCode.Conflict, "administration.cannot_suspend_administrator");
        }

        using var unknown = await admin.Http.PutAsync(Url(Guid.NewGuid()), content: null, Token);
        using var unknownEnd = await admin.Http.DeleteAsync(Url(Guid.NewGuid()), Token);
        await ProblemAssert.HasCodeAsync(unknown, HttpStatusCode.NotFound, "users.not_found");
        await ProblemAssert.HasCodeAsync(unknownEnd, HttpStatusCode.NotFound, "users.not_found");
    }

    private static string Url(Guid userId) => $"/api/administration/users/{userId}/suspension";

    private static async Task SuspendAsync(SignedInClient admin, Guid userId)
    {
        using var response = await admin.Http.PutAsync(Url(userId), content: null, Token);
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
    }

    private static Task<HttpResponseMessage> LoginAsync(SignedInClient client, string password) =>
        client.Http.PostAsJsonAsync("/api/auth/login", new LoginRequest(client.User.UserName, password), Token);
}
