using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using RealTimeChat.Infrastructure.Identity;
using RealTimeChat.Infrastructure.Persistence;
using RealTimeChat.Infrastructure.Persistence.Interceptors;

namespace RealTimeChat.UnitTests.Infrastructure;

public class AuditInterceptorTests
{
    private static readonly DateTimeOffset Now = new(2030, 1, 2, 3, 4, 5, TimeSpan.Zero);

    [Fact]
    public async Task Added_entity_gets_its_creation_time()
    {
        await using var context = CreateContext();
        var user = new ApplicationUser { DisplayName = "Mona" };
        context.Add(user);

        await context.SaveChangesAsync(TestContext.Current.CancellationToken);

        Assert.Equal(Now, user.CreatedAt);
        Assert.Null(user.UpdatedAt);
    }

    [Fact]
    public async Task Modified_entity_gets_its_update_time_only()
    {
        await using var context = CreateContext();
        var user = new ApplicationUser { DisplayName = "Mona" };
        context.Attach(user);
        user.DisplayName = "Mona Ali";

        await context.SaveChangesAsync(TestContext.Current.CancellationToken);

        Assert.Equal(default, user.CreatedAt);
        Assert.Equal(Now, user.UpdatedAt);
    }

    private static ApplicationDbContext CreateContext() => new(
        new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseNpgsql()
            .AddInterceptors(new AuditInterceptor(new FixedTimeProvider()), new SkipDatabaseInterceptor())
            .Options);

    private sealed class FixedTimeProvider : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => Now;
    }

    // Stops before any command is sent, so these tests need no database.
    private sealed class SkipDatabaseInterceptor : SaveChangesInterceptor
    {
        public override ValueTask<InterceptionResult<int>> SavingChangesAsync(
            DbContextEventData eventData,
            InterceptionResult<int> result,
            CancellationToken cancellationToken = default) =>
            ValueTask.FromResult(InterceptionResult<int>.SuppressWithResult(0));
    }
}
