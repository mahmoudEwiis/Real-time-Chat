using Microsoft.EntityFrameworkCore;
using Npgsql;
using RealTimeChat.Application.Conversations;
using RealTimeChat.Application.Reports;
using RealTimeChat.Application.Users;
using RealTimeChat.Domain.Common;
using RealTimeChat.Domain.Conversations;
using RealTimeChat.Domain.Reports;
using RealTimeChat.Infrastructure.Persistence;

namespace RealTimeChat.Infrastructure.Reports;

internal sealed class ReportService(ApplicationDbContext dbContext, TimeProvider timeProvider) : IReportService
{
    public async Task<Result> ReportMessageAsync(
        Guid userId,
        Guid messageId,
        ReportRequest request,
        CancellationToken cancellationToken)
    {
        var message = await dbContext.Messages
            .AsNoTracking()
            .SingleOrDefaultAsync(
                item => item.Id == messageId
                    && item.Kind == MessageKind.Text
                    && item.DeletedAt == null
                    && dbContext.Set<ConversationMember>().Any(member =>
                        member.ConversationId == item.ConversationId
                        && member.UserId == userId
                        && member.HiddenUpToNumber < item.Number),
                cancellationToken);
        if (message is null)
        {
            return MessageErrors.NotFound;
        }

        if (message.SenderId == userId)
        {
            return ReportErrors.OwnReport;
        }

        var (reason, details, now) = Read(request);
        var existing = await dbContext.Reports.SingleOrDefaultAsync(
            report => report.ReporterId == userId && report.MessageId == messageId, cancellationToken);
        if (existing is null)
        {
            dbContext.Reports.Add(Report.AboutMessage(userId, message, reason, details, now));
        }
        else
        {
            existing.Repeat(message, reason, details, now);
        }

        await SaveAsync(cancellationToken);
        return Result.Success();
    }

    public async Task<Result> ReportUserAsync(
        Guid userId,
        Guid reportedUserId,
        ReportRequest request,
        CancellationToken cancellationToken)
    {
        if (userId == reportedUserId)
        {
            return ReportErrors.OwnReport;
        }

        if (!await dbContext.Users.AnyAsync(user => user.Id == reportedUserId, cancellationToken))
        {
            return UserErrors.NotFound;
        }

        var (reason, details, now) = Read(request);
        var existing = await dbContext.Reports.SingleOrDefaultAsync(
            report => report.ReporterId == userId
                && report.ReportedUserId == reportedUserId
                && report.MessageId == null,
            cancellationToken);
        if (existing is null)
        {
            dbContext.Reports.Add(Report.AboutUser(userId, reportedUserId, reason, details, now));
        }
        else
        {
            existing.Repeat(message: null, reason, details, now);
        }

        await SaveAsync(cancellationToken);
        return Result.Success();
    }

    private (ReportReason Reason, string? Details, DateTimeOffset Now) Read(ReportRequest request) =>
        (request.Reason!.Value,
            string.IsNullOrWhiteSpace(request.Details) ? null : request.Details.Trim(),
            timeProvider.GetUtcNow());

    private async Task SaveAsync(CancellationToken cancellationToken)
    {
        try
        {
            await dbContext.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException exception) when (exception.InnerException is PostgresException
        {
            SqlState: PostgresErrorCodes.UniqueViolation,
        })
        {
            // The user pressed the button twice. The first one is stored.
        }
    }
}
