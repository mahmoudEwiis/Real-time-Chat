using System.Net.Http.Json;
using RealTimeChat.Application.Authentication;

namespace RealTimeChat.IntegrationTests.Auth;

internal static class TestUser
{
    public const string Password = "correct horse battery";

    /// <summary>Creates a request with a unique name, so tests can share one database.</summary>
    public static RegisterRequest NewRegistration()
    {
        var name = $"user_{Guid.NewGuid():N}"[..20];
        return new RegisterRequest(name, "Mona Ali", $"{name}@example.com", Password);
    }

    public static async Task<RegisterRequest> RegisterAsync(HttpClient client)
    {
        var request = NewRegistration();
        using var response = await client.PostAsJsonAsync("/api/auth/register", request, TestContext.Current.CancellationToken);
        response.EnsureSuccessStatusCode();
        return request;
    }
}
