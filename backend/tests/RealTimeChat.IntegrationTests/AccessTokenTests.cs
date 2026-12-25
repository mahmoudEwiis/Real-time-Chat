using System.Net;
using System.Net.Http.Headers;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using RealTimeChat.Application.Authentication;
using RealTimeChat.Infrastructure.Authentication;

namespace RealTimeChat.IntegrationTests;

public class AccessTokenTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    [Fact]
    public async Task Endpoint_without_attributes_rejects_anonymous_requests()
    {
        Assert.Equal(HttpStatusCode.Unauthorized, await GetStatusAsync("/test/secured", token: null));
    }

    [Fact]
    public async Task Issued_token_is_accepted_and_identifies_the_user()
    {
        using var client = CreateClient(Issue());

        var name = await client.GetStringAsync("/test/secured", TestContext.Current.CancellationToken);

        Assert.Equal("mona", name);
    }

    [Fact]
    public async Task Role_claims_control_access()
    {
        Assert.Equal(HttpStatusCode.Forbidden, await GetStatusAsync("/test/secured/admin", Issue()));
        Assert.Equal(HttpStatusCode.OK, await GetStatusAsync("/test/secured/admin", Issue("Admin")));
    }

    [Theory]
    [InlineData("another-signing-key-that-is-long-enough-0123", "realtimechat", "realtimechat-client", 0)]
    [InlineData(ApiFactory.SigningKey, "someone-else", "realtimechat-client", 0)]
    [InlineData(ApiFactory.SigningKey, "realtimechat", "another-client", 0)]
    [InlineData(ApiFactory.SigningKey, "realtimechat", "realtimechat-client", -60)]
    public async Task Forged_or_expired_token_is_rejected(string key, string issuer, string audience, int issuedMinutesAgo)
    {
        var options = Options.Create(new JwtOptions { SigningKey = key, Issuer = issuer, Audience = audience });
        var tokens = new JwtAccessTokenIssuer(options, new OffsetTimeProvider(TimeSpan.FromMinutes(issuedMinutesAgo)));

        var token = tokens.Issue(Guid.NewGuid(), Guid.NewGuid(), "mona", []).Value;

        Assert.Equal(HttpStatusCode.Unauthorized, await GetStatusAsync("/test/secured", token));
    }

    [Fact]
    public void Api_does_not_start_with_a_weak_signing_key()
    {
        using var host = factory.WithWebHostBuilder(builder => builder.UseSetting("Jwt:SigningKey", "short"));

        Assert.Throws<OptionsValidationException>(host.CreateClient);
    }

    private string Issue(params string[] roles) =>
        factory.Services.GetRequiredService<IAccessTokenIssuer>().Issue(Guid.NewGuid(), Guid.NewGuid(), "mona", roles).Value;

    private HttpClient CreateClient(string? token)
    {
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = token is null ? null : new AuthenticationHeaderValue("Bearer", token);
        return client;
    }

    private async Task<HttpStatusCode> GetStatusAsync(string path, string? token)
    {
        using var client = CreateClient(token);
        using var response = await client.GetAsync(path, TestContext.Current.CancellationToken);
        return response.StatusCode;
    }

    private sealed class OffsetTimeProvider(TimeSpan offset) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => base.GetUtcNow() + offset;
    }
}
