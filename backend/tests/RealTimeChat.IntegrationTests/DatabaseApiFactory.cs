using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using RealTimeChat.Infrastructure.Persistence;
using RealTimeChat.IntegrationTests;

[assembly: AssemblyFixture(typeof(DatabaseApiFactory))]

namespace RealTimeChat.IntegrationTests;

/// <summary>
/// Hosts the API on a new, temporary PostgreSQL database that is dropped after the test run.
/// The server comes from the same setting as the API: user secrets locally, the environment in CI.
/// </summary>
public sealed class DatabaseApiFactory : ApiFactory, IAsyncLifetime
{
    private readonly string _connectionString = CreateConnectionString();

    protected override string ConnectionString => _connectionString;

    public async ValueTask InitializeAsync()
    {
        await using var scope = Services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<ApplicationDbContext>().Database.MigrateAsync();
    }

    public override async ValueTask DisposeAsync()
    {
        await using (var scope = Services.CreateAsyncScope())
        {
            await scope.ServiceProvider.GetRequiredService<ApplicationDbContext>().Database.EnsureDeletedAsync();
        }

        await base.DisposeAsync();

        if (Directory.Exists(StoragePath))
        {
            Directory.Delete(StoragePath, recursive: true);
        }
    }

    private static string CreateConnectionString()
    {
        var server = new ConfigurationBuilder()
            .AddUserSecrets(typeof(Program).Assembly, optional: true)
            .AddEnvironmentVariables()
            .Build()
            .GetConnectionString("Database")
            ?? throw new InvalidOperationException("Set the 'Database' connection string to run the database tests.");

        return new NpgsqlConnectionStringBuilder(server)
        {
            Database = $"realtimechat_test_{Guid.NewGuid():N}",
        }.ConnectionString;
    }
}
