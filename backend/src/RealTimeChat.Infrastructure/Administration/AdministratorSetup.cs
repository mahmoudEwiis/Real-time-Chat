using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using RealTimeChat.Infrastructure.Authentication;
using RealTimeChat.Infrastructure.Persistence;
using RealTimeChat.Infrastructure.Persistence.Configurations;

namespace RealTimeChat.Infrastructure.Administration;

/// <summary>
/// Gives the role of administrator to the users in the settings. No endpoint can do it, so a stolen
/// account cannot make others administrators.
/// </summary>
internal sealed partial class AdministratorSetup(
    ApplicationDbContext dbContext,
    SessionService sessions,
    ILookupNormalizer normalizer,
    IOptions<AdministrationOptions> options,
    ILogger<AdministratorSetup> logger)
{
    public async Task RunAsync(CancellationToken cancellationToken)
    {
        if (options.Value.UserNames is not { } setting)
        {
            return;
        }

        var names = setting
            .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Select(name => normalizer.NormalizeName(name))
            .ToHashSet();
        var users = await dbContext.Users
            .Where(user => names.Contains(user.NormalizedUserName!))
            .Select(user => new { user.Id, user.NormalizedUserName })
            .ToListAsync(cancellationToken);
        foreach (var name in names.Except(users.Select(user => user.NormalizedUserName!)))
        {
            // Whoever registers this name first would become an administrator at the next start.
            LogUnknownUser(name);
        }

        var roles = await dbContext.UserRoles
            .Where(role => role.RoleId == IdentityConfiguration.AdministratorRoleId)
            .ToListAsync(cancellationToken);
        var removed = roles.Where(role => users.TrueForAll(user => user.Id != role.UserId)).ToList();
        var added = users.Where(user => roles.TrueForAll(role => role.UserId != user.Id)).ToList();
        dbContext.UserRoles.RemoveRange(removed);
        dbContext.UserRoles.AddRange(added.Select(user => new IdentityUserRole<Guid>
        {
            UserId = user.Id,
            RoleId = IdentityConfiguration.AdministratorRoleId,
        }));
        await dbContext.SaveChangesAsync(cancellationToken);

        foreach (var role in removed)
        {
            // Their access tokens still contain the role.
            await sessions.RevokeAllAsync(role.UserId, cancellationToken);
            LogRemoved(role.UserId);
        }

        foreach (var user in added)
        {
            LogAdded(user.Id);
        }
    }

    [LoggerMessage(LogLevel.Warning, "No user has the name {UserName}, which the settings give to an administrator")]
    private partial void LogUnknownUser(string userName);

    [LoggerMessage(LogLevel.Information, "User {UserId} is an administrator now")]
    private partial void LogAdded(Guid userId);

    [LoggerMessage(LogLevel.Information, "User {UserId} is not an administrator any more")]
    private partial void LogRemoved(Guid userId);
}

public static class AdministratorSetupExtensions
{
    /// <summary>Must come after the migrations.</summary>
    public static async Task SetUpAdministratorsAsync(this IServiceProvider services)
    {
        await using var scope = services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<AdministratorSetup>().RunAsync(CancellationToken.None);
    }
}
