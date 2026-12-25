using FluentValidation;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using RealTimeChat.Api.RateLimiting;
using RealTimeChat.IntegrationTests.Support;

namespace RealTimeChat.IntegrationTests;

/// <summary>Hosts the API without a database, for tests that must not depend on one.</summary>
public class ApiFactory : WebApplicationFactory<Program>
{
    public const string SigningKey = "integration-tests-only-signing-key-0123456789";

    public ApiFactory()
    {
        // Secure cookies are only sent over https.
        ClientOptions.BaseAddress = new Uri("https://localhost");
    }

    protected string StoragePath { get; } = Path.Combine(Path.GetTempPath(), $"realtimechat-tests-{Guid.NewGuid():N}");

    // Nothing listens here, so accidental database access fails instead of touching a real one.
    protected virtual string ConnectionString => "Host=127.0.0.1;Port=1;Database=none;Username=none;Timeout=1";

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.UseSetting("ConnectionStrings:Database", ConnectionString);
        builder.UseSetting("Storage:RootPath", StoragePath);
        builder.UseSetting("Jwt:SigningKey", SigningKey);
        // Every test comes from the same address, so only the rate limit tests use real limits.
        foreach (var limit in typeof(RateLimitOptions).GetProperties())
        {
            builder.UseSetting($"{RateLimitOptions.SectionName}:{limit.Name}", "100000");
        }

        builder.UseSetting("Presence:OfflineDelay", "00:00:00.2");
        builder.ConfigureTestServices(services =>
        {
            services.AddControllers().AddApplicationPart(typeof(SampleController).Assembly);
            services.AddScoped<IValidator<SampleRequest>, SampleRequestValidator>();
        });
    }
}
