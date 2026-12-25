using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc;

namespace RealTimeChat.IntegrationTests;

public class RequestValidationTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    [Fact]
    public async Task Invalid_request_returns_errors_by_field()
    {
        using var client = factory.CreateClient();

        using var response = await client.PostAsJsonAsync(
            "/test/validated", new { name = "a" }, TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await response.Content.ReadFromJsonAsync<ValidationProblemDetails>(
            TestContext.Current.CancellationToken);
        Assert.Contains("name", problem!.Errors.Keys);
    }

    [Fact]
    public async Task Valid_request_reaches_the_action()
    {
        using var client = factory.CreateClient();

        using var response = await client.PostAsJsonAsync(
            "/test/validated", new { name = "Mona" }, TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }
}
