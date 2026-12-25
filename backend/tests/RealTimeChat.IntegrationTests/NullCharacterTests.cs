using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc;
using RealTimeChat.IntegrationTests.Auth;

namespace RealTimeChat.IntegrationTests;

/// <summary>PostgreSQL rejects the character U+0000, which must not surface as a server error.</summary>
public class NullCharacterTests(DatabaseApiFactory factory)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Null_character_in_a_body_is_rejected()
    {
        using var client = await SignedInClient.CreateAsync(factory);

        using var profile = await client.Http.PutAsJsonAsync(
            "/api/users/me", new { displayName = "Mona", bio = "a\0b" }, Token);
        using var login = await client.Http.PostAsJsonAsync(
            "/api/auth/login", new { login = "a\0b", password = "secret" }, Token);

        await AssertInvalidAsync(profile, "bio");
        await AssertInvalidAsync(login, "login");
    }

    [Theory]
    [InlineData("/api/users?query=ab%00c", "query")]
    [InlineData("/api/messages?query=ab%00c", "query")]
    [InlineData("/api/users?query=ab&cursor=a%00b", "cursor")]
    public async Task Null_character_in_a_query_is_rejected(string url, string field)
    {
        using var client = await SignedInClient.CreateAsync(factory);

        using var response = await client.Http.GetAsync(url, Token);

        await AssertInvalidAsync(response, field);
    }

    private static async Task AssertInvalidAsync(HttpResponseMessage response, string field)
    {
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await response.Content.ReadFromJsonAsync<ValidationProblemDetails>(Token);
        Assert.Equal(field, Assert.Single(problem!.Errors.Keys), ignoreCase: true);
    }
}
