using FluentValidation;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using RealTimeChat.IntegrationTests.Support;

namespace RealTimeChat.IntegrationTests;

public sealed class ApiFactory : WebApplicationFactory<Program>
{
    public const string SigningKey = "integration-tests-only-signing-key-0123456789";

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        // Nothing listens here: tests in this project must not depend on a developer database.
        builder.UseSetting("ConnectionStrings:Database", "Host=127.0.0.1;Port=1;Database=none;Username=none;Timeout=1");
        builder.UseSetting("Jwt:SigningKey", SigningKey);
        builder.ConfigureTestServices(services =>
        {
            services.AddControllers().AddApplicationPart(typeof(SampleController).Assembly);
            services.AddScoped<IValidator<SampleRequest>, SampleRequestValidator>();
        });
    }
}
