using System.Net;
using System.Net.Http.Json;
using RealTimeChat.Application.Authentication;
using RealTimeChat.IntegrationTests.Support;

namespace RealTimeChat.IntegrationTests.Auth;

public class SessionTests(DatabaseApiFactory factory)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Logout_ends_only_the_current_session()
    {
        using var laptop = await SignedInClient.CreateAsync(factory);
        using var phone = await SignedInClient.CreateAsync(factory, laptop.User);

        using var logout = await laptop.Http.PostAsync("/api/auth/logout", content: null, Token);

        Assert.Equal(HttpStatusCode.NoContent, logout.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, await RefreshStatusAsync(laptop));
        Assert.Equal(HttpStatusCode.OK, await RefreshStatusAsync(phone));
    }

    [Fact]
    public async Task Logout_without_a_session_succeeds()
    {
        using var client = factory.CreateClient();

        using var response = await client.PostAsync("/api/auth/logout", content: null, Token);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
    }

    [Fact]
    public async Task User_can_end_a_session_from_another_device()
    {
        using var laptop = await SignedInClient.CreateAsync(factory);
        using var phone = await SignedInClient.CreateAsync(factory, laptop.User);
        var sessions = await ListAsync(laptop);
        Assert.Equal(2, sessions.Count);
        var other = Assert.Single(sessions, session => !session.IsCurrent);

        using var response = await laptop.Http.DeleteAsync($"/api/sessions/{other.Id}", Token);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, await RefreshStatusAsync(phone));
        Assert.True(Assert.Single(await ListAsync(laptop)).IsCurrent);
    }

    [Fact]
    public async Task User_can_end_all_other_sessions()
    {
        using var laptop = await SignedInClient.CreateAsync(factory);
        using var phone = await SignedInClient.CreateAsync(factory, laptop.User);
        using var tablet = await SignedInClient.CreateAsync(factory, laptop.User);

        using var response = await laptop.Http.DeleteAsync("/api/sessions/others", Token);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(HttpStatusCode.OK, await RefreshStatusAsync(laptop));
        Assert.Equal(HttpStatusCode.Unauthorized, await RefreshStatusAsync(phone));
        Assert.Equal(HttpStatusCode.Unauthorized, await RefreshStatusAsync(tablet));
    }

    [Fact]
    public async Task User_cannot_end_someone_elses_session()
    {
        using var victim = await SignedInClient.CreateAsync(factory);
        using var attacker = await SignedInClient.CreateAsync(factory);
        var target = Assert.Single(await ListAsync(victim));

        using var response = await attacker.Http.DeleteAsync($"/api/sessions/{target.Id}", Token);

        await ProblemAssert.HasCodeAsync(response, HttpStatusCode.NotFound, "auth.session_not_found");
        Assert.Equal(HttpStatusCode.OK, await RefreshStatusAsync(victim));
    }

    [Fact]
    public async Task Access_token_stops_working_with_its_session()
    {
        using var laptop = await SignedInClient.CreateAsync(factory);
        using var phone = await SignedInClient.CreateAsync(factory, laptop.User);

        using var revoke = await laptop.Http.DeleteAsync($"/api/sessions/{phone.SessionId}", Token);
        using var phoneRequest = await phone.Http.GetAsync("/api/users/me", Token);
        using var logout = await laptop.Http.PostAsync("/api/auth/logout", content: null, Token);
        using var laptopRequest = await laptop.Http.GetAsync("/api/users/me", Token);

        Assert.Equal(HttpStatusCode.NoContent, revoke.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, phoneRequest.StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, logout.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, laptopRequest.StatusCode);
    }

    private static async Task<List<SessionResponse>> ListAsync(SignedInClient client) =>
        (await client.Http.GetFromJsonAsync<List<SessionResponse>>("/api/sessions", Token))!;

    private static async Task<HttpStatusCode> RefreshStatusAsync(SignedInClient client)
    {
        using var response = await client.RefreshAsync();
        return response.StatusCode;
    }
}
