using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc;
using RealTimeChat.Application.Users;
using RealTimeChat.IntegrationTests.Support;

namespace RealTimeChat.IntegrationTests.Auth;

public class RegistrationTests(DatabaseApiFactory factory)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task New_user_is_created_without_exposing_the_password()
    {
        using var client = factory.CreateClient();
        var request = TestUser.NewRegistration();

        using var response = await client.PostAsJsonAsync("/api/auth/register", request, Token);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.DoesNotContain("password", await response.Content.ReadAsStringAsync(Token), StringComparison.OrdinalIgnoreCase);
        var user = await response.Content.ReadFromJsonAsync<UserResponse>(Token);
        Assert.Equal(request.UserName, user!.UserName);
    }

    [Fact]
    public async Task User_name_and_email_are_unique_regardless_of_case()
    {
        using var client = factory.CreateClient();
        var existing = await TestUser.RegisterAsync(client);

        using var sameName = await client.PostAsJsonAsync(
            "/api/auth/register",
            TestUser.NewRegistration() with { UserName = existing.UserName.ToUpperInvariant() },
            Token);
        using var sameEmail = await client.PostAsJsonAsync(
            "/api/auth/register",
            TestUser.NewRegistration() with { Email = existing.Email.ToUpperInvariant() },
            Token);

        await ProblemAssert.HasCodeAsync(sameName, HttpStatusCode.Conflict, "auth.user_name_taken");
        await ProblemAssert.HasCodeAsync(sameEmail, HttpStatusCode.Conflict, "auth.email_taken");
    }

    [Fact]
    public async Task Concurrent_registrations_create_only_one_user()
    {
        using var client = factory.CreateClient();
        var request = TestUser.NewRegistration();

        var responses = await Task.WhenAll(
            Enumerable.Range(0, 5).Select(_ => client.PostAsJsonAsync("/api/auth/register", request, Token)));

        Assert.Single(responses, response => response.StatusCode == HttpStatusCode.Created);
        Assert.Equal(4, responses.Count(response => response.StatusCode == HttpStatusCode.Conflict));
    }

    [Fact]
    public async Task Invalid_fields_are_reported_together()
    {
        using var client = factory.CreateClient();

        using var response = await client.PostAsJsonAsync(
            "/api/auth/register",
            new { userName = "a b", displayName = "", email = "nope", password = "short" },
            Token);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await response.Content.ReadFromJsonAsync<ValidationProblemDetails>(Token);
        Assert.Equal(["displayName", "email", "password", "userName"], problem!.Errors.Keys.Order());
    }

    [Theory]
    [InlineData("\u200B\u200B")]
    [InlineData("\u3164")]
    [InlineData("\u200D")]
    [InlineData("Ali\u202Egnp.exe")]
    [InlineData("Omar\u200B Ali")]
    [InlineData("Omar\nAli")]
    public async Task Misleading_name_is_rejected(string name)
    {
        using var client = factory.CreateClient();

        using var response = await client.PostAsJsonAsync(
            "/api/auth/register", TestUser.NewRegistration() with { DisplayName = name }, Token);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await response.Content.ReadFromJsonAsync<ValidationProblemDetails>(Token);
        Assert.Equal("displayName", Assert.Single(problem!.Errors.Keys));
    }

    [Theory]
    [InlineData("سارة مُحمّد")]
    [InlineData("Zoë O'Brien-Smith")]
    [InlineData("می\u200Cخواهم")]
    [InlineData("👩\u200D💻")]
    public async Task Readable_name_in_any_language_is_accepted(string name)
    {
        using var client = factory.CreateClient();

        using var response = await client.PostAsJsonAsync(
            "/api/auth/register", TestUser.NewRegistration() with { DisplayName = name }, Token);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
    }
}
