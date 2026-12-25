using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc;
using RealTimeChat.Domain.Common;

namespace RealTimeChat.IntegrationTests;

public class ErrorHandlingTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    [Fact]
    public async Task Unhandled_exception_returns_problem_without_internal_details()
    {
        using var client = factory.CreateClient();

        using var response = await client.GetAsync("/test/throws", TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var body = await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken);
        Assert.DoesNotContain("Sensitive detail", body, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Rejected_request_keeps_its_client_error_status()
    {
        using var client = factory.CreateClient();

        using var response = await client.GetAsync("/test/too-large", TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.RequestEntityTooLarge, response.StatusCode);
    }

    [Theory]
    [InlineData(ErrorType.Validation, HttpStatusCode.BadRequest)]
    [InlineData(ErrorType.Unauthorized, HttpStatusCode.Unauthorized)]
    [InlineData(ErrorType.Forbidden, HttpStatusCode.Forbidden)]
    [InlineData(ErrorType.NotFound, HttpStatusCode.NotFound)]
    [InlineData(ErrorType.Conflict, HttpStatusCode.Conflict)]
    public async Task Expected_failure_maps_to_status_and_code(ErrorType type, HttpStatusCode expected)
    {
        using var client = factory.CreateClient();

        using var response = await client.GetAsync($"/test/fails/{type}", TestContext.Current.CancellationToken);

        Assert.Equal(expected, response.StatusCode);
        var problem = await response.Content.ReadFromJsonAsync<ProblemDetails>(TestContext.Current.CancellationToken);
        Assert.Equal("test.failed", problem!.Extensions["code"]?.ToString());
    }
}
