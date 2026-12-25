using System.Net;
using System.Net.Http.Json;
using RealTimeChat.Application.Users;
using RealTimeChat.IntegrationTests.Auth;
using RealTimeChat.IntegrationTests.Support;

namespace RealTimeChat.IntegrationTests.Users;

public class ProfileTests(DatabaseApiFactory factory)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task User_can_read_and_update_their_account()
    {
        using var client = await SignedInClient.CreateAsync(factory);

        using var update = await client.Http.PutAsJsonAsync(
            "/api/users/me", new UpdateProfileRequest("  منى علي ", "  "), Token);

        Assert.Equal(HttpStatusCode.OK, update.StatusCode);
        var account = await client.Http.GetFromJsonAsync<UserResponse>("/api/users/me", Token);
        Assert.Equal("منى علي", account!.DisplayName);
        Assert.Null(account.Bio);
        Assert.Equal(client.User.Email, account.Email);
    }

    [Fact]
    public async Task Too_long_bio_is_rejected()
    {
        using var client = await SignedInClient.CreateAsync(factory);

        using var response = await client.Http.PutAsJsonAsync(
            "/api/users/me", new UpdateProfileRequest("Mona", new string('a', UserRules.BioMaxLength + 1)), Token);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Public_profile_is_found_regardless_of_case_and_hides_the_email()
    {
        using var client = await SignedInClient.CreateAsync(factory);
        using var other = await SignedInClient.CreateAsync(factory);

        var body = await client.Http.GetStringAsync($"/api/users/{other.User.UserName.ToUpperInvariant()}", Token);

        Assert.Contains(other.User.UserName, body, StringComparison.Ordinal);
        Assert.DoesNotContain("email", body, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("@", body, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Unknown_profile_is_not_found()
    {
        using var client = await SignedInClient.CreateAsync(factory);

        using var response = await client.Http.GetAsync("/api/users/nobody_here", Token);

        await ProblemAssert.HasCodeAsync(response, HttpStatusCode.NotFound, "users.not_found");
    }

    [Theory]
    [InlineData("/api/users/me")]
    [InlineData("/api/users/someone")]
    [InlineData("/api/sessions")]
    public async Task Anonymous_requests_are_rejected(string path)
    {
        using var client = factory.CreateClient();

        using var response = await client.GetAsync(path, Token);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }
}
