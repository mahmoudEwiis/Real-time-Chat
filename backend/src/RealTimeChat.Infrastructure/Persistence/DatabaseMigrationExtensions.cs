using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace RealTimeChat.Infrastructure.Persistence;

public static class DatabaseMigrationExtensions
{
    /// <summary>
    /// Updates the database before the API starts, if "Database:MigrateOnStart" is set. It is meant
    /// for hosts that cannot run a separate step for each release.
    /// </summary>
    public static async Task MigrateDatabaseIfConfiguredAsync(this IServiceProvider services)
    {
        if (!services.GetRequiredService<IConfiguration>().GetValue<bool>("Database:MigrateOnStart"))
        {
            return;
        }

        await using var scope = services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<ApplicationDbContext>().Database.MigrateAsync();
    }
}
