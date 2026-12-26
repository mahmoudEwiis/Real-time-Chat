using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using RealTimeChat.Application.Administration;
using RealTimeChat.Application.Common;
using RealTimeChat.Application.Users;
using RealTimeChat.Domain.Common;
using RealTimeChat.Infrastructure.Authentication;
using RealTimeChat.Infrastructure.Identity;
using RealTimeChat.Infrastructure.Persistence;
using RealTimeChat.Infrastructure.Persistence.Configurations;

namespace RealTimeChat.Infrastructure.Administration;

internal sealed partial class AdministrationService(
    ApplicationDbContext dbContext,
    SessionService sessions,
    TimeProvider timeProvider,
    ILogger<AdministrationService> logger) : IAdministrationService
{
    public async Task<CursorPage<ReportResponse>> ListReportsAsync(
        ListReportsRequest request,
        CancellationToken cancellationToken)
    {
        var isResolved = request.Status is ReportStatus.Resolved;
        var reports = dbContext.Reports.Where(report => report.ResolvedAt != null == isResolved);
        if (request.Cursor is not null && TimeCursor.TryParse(request.Cursor, out var last))
        {
            reports = reports.Where(report => EF.Functions.LessThan(
                ValueTuple.Create(report.ReportedAt, report.Id),
                ValueTuple.Create(last.Time, last.Id)));
        }

        var items = await (
            from report in reports
            join reporter in dbContext.Users on report.ReporterId equals reporter.Id
            join reported in dbContext.Users on report.ReportedUserId equals reported.Id
            orderby report.ReportedAt descending, report.Id descending
            select new ReportResponse(
                report.Id,
                report.Reason,
                report.Details,
                report.ReportedAt,
                new UserProfileResponse(
                    reporter.Id,
                    reporter.UserName!,
                    reporter.DisplayName,
                    reporter.Bio,
                    UserMappings.GetAvatarUrl(reporter.AvatarId)),
                new ReportedUserResponse(
                    new UserProfileResponse(
                        reported.Id,
                        reported.UserName!,
                        reported.DisplayName,
                        reported.Bio,
                        UserMappings.GetAvatarUrl(reported.AvatarId)),
                    reported.SuspendedAt,
                    dbContext.Reports.Count(other =>
                        other.ReportedUserId == reported.Id && other.ResolvedAt == null)),
                report.MessageId == null
                    ? null
                    : new ReportedMessageResponse(report.MessageId.Value, report.MessageBody!),
                report.ResolvedAt == null
                    ? null
                    : new ReportResolutionResponse(
                        report.ResolvedAt.Value,
                        dbContext.Users
                            .Where(user => user.Id == report.ResolvedById)
                            .Select(user => user.UserName!)
                            .First())))
            // One extra row tells whether there is another page.
            .Take(request.Limit + 1)
            .ToListAsync(cancellationToken);

        if (items.Count <= request.Limit)
        {
            return new CursorPage<ReportResponse>(items, NextCursor: null);
        }

        items.RemoveAt(request.Limit);
        var cursor = new TimeCursor(items[^1].ReportedAt, items[^1].Id);
        return new CursorPage<ReportResponse>(items, cursor.ToString());
    }

    public async Task<Result> ResolveReportAsync(
        Guid administratorId,
        Guid reportId,
        CancellationToken cancellationToken)
    {
        var report = await dbContext.Reports.SingleOrDefaultAsync(item => item.Id == reportId, cancellationToken);
        if (report is null)
        {
            return AdministrationErrors.ReportNotFound;
        }

        report.Resolve(administratorId, timeProvider.GetUtcNow());
        await dbContext.SaveChangesAsync(cancellationToken);
        return Result.Success();
    }

    public async Task<Result> ReopenReportAsync(Guid reportId, CancellationToken cancellationToken)
    {
        var report = await dbContext.Reports.SingleOrDefaultAsync(item => item.Id == reportId, cancellationToken);
        if (report is null)
        {
            return AdministrationErrors.ReportNotFound;
        }

        report.Reopen();
        await dbContext.SaveChangesAsync(cancellationToken);
        return Result.Success();
    }

    public async Task<Result> SuspendUserAsync(
        Guid administratorId,
        Guid userId,
        CancellationToken cancellationToken)
    {
        if (!await dbContext.Users.AnyAsync(user => user.Id == userId, cancellationToken))
        {
            return UserErrors.NotFound;
        }

        if (await dbContext.UserRoles.AnyAsync(
            role => role.UserId == userId && role.RoleId == IdentityConfiguration.AdministratorRoleId,
            cancellationToken))
        {
            return AdministrationErrors.CannotSuspendAdministrator;
        }

        if (await SetSuspensionAsync(userId, timeProvider.GetUtcNow(), cancellationToken))
        {
            LogSuspended(administratorId, userId);
        }

        // Also when it is repeated, in case it was interrupted here the first time.
        await sessions.RevokeAllAsync(userId, cancellationToken);
        return Result.Success();
    }

    public async Task<Result> EndSuspensionAsync(
        Guid administratorId,
        Guid userId,
        CancellationToken cancellationToken)
    {
        if (!await dbContext.Users.AnyAsync(user => user.Id == userId, cancellationToken))
        {
            return UserErrors.NotFound;
        }

        if (await SetSuspensionAsync(userId, suspendedAt: null, cancellationToken))
        {
            LogSuspensionEnded(administratorId, userId);
        }

        return Result.Success();
    }

    /// <summary>Returns false if there was nothing to change.</summary>
    private async Task<bool> SetSuspensionAsync(
        Guid userId,
        DateTimeOffset? suspendedAt,
        CancellationToken cancellationToken)
    {
        // Identity writes back all columns of a user. With a new stamp, a login that has read the
        // user before cannot undo the change.
        var stamp = Guid.NewGuid().ToString();
        var changed = await dbContext.Users
            .Where(user => user.Id == userId && user.SuspendedAt == null == (suspendedAt != null))
            .ExecuteUpdateAsync(
                update => update
                    .SetProperty(user => user.SuspendedAt, suspendedAt)
                    .SetProperty(user => user.ConcurrencyStamp, stamp),
                cancellationToken);

        return changed > 0;
    }

    [LoggerMessage(LogLevel.Information, "Administrator {AdministratorId} suspended user {UserId}")]
    private partial void LogSuspended(Guid administratorId, Guid userId);

    [LoggerMessage(LogLevel.Information, "Administrator {AdministratorId} ended the suspension of user {UserId}")]
    private partial void LogSuspensionEnded(Guid administratorId, Guid userId);
}
