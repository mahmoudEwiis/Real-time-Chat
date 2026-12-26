using RealTimeChat.Domain.Common;
using RealTimeChat.Domain.Conversations;

namespace RealTimeChat.Domain.Reports;

/// <summary>Somebody asks the administrators to look at a message, or at a person.</summary>
public sealed class Report : Entity
{
    public const int DetailsMaxLength = 1000;

    private Report()
    {
    }

    public Guid ReporterId { get; private set; }

    /// <summary>The person, or the sender of the message.</summary>
    public Guid ReportedUserId { get; private set; }

    /// <summary>Null when the report is about the person. The message may not exist any more.</summary>
    public Guid? MessageId { get; private set; }

    /// <summary>What the message said. A copy, because the sender can still edit or delete it.</summary>
    public string? MessageBody { get; private set; }

    public ReportReason Reason { get; private set; }

    /// <summary>What the reporter wrote about it.</summary>
    public string? Details { get; private set; }

    public DateTimeOffset ReportedAt { get; private set; }

    /// <summary>Null while no administrator has handled the report.</summary>
    public DateTimeOffset? ResolvedAt { get; private set; }

    public Guid? ResolvedById { get; private set; }

    public static Report AboutUser(
        Guid reporterId,
        Guid userId,
        ReportReason reason,
        string? details,
        DateTimeOffset now)
    {
        CheckReporter(reporterId, userId);

        var report = new Report { ReporterId = reporterId, ReportedUserId = userId };
        report.Describe(reason, details, now);
        return report;
    }

    public static Report AboutMessage(
        Guid reporterId,
        Message message,
        ReportReason reason,
        string? details,
        DateTimeOffset now)
    {
        CheckReporter(reporterId, message.SenderId);

        var report = new Report
        {
            ReporterId = reporterId,
            ReportedUserId = message.SenderId,
            MessageId = message.Id,
        };
        report.Repeat(message, reason, details, now);
        return report;
    }

    /// <summary>An administrator has handled it. The first one counts.</summary>
    public void Resolve(Guid administratorId, DateTimeOffset now)
    {
        if (ResolvedAt is null)
        {
            ResolvedAt = now;
            ResolvedById = administratorId;
        }
    }

    public void Reopen()
    {
        ResolvedAt = null;
        ResolvedById = null;
    }

    /// <summary>The reporter says it again, maybe differently. The latest version counts, and is open.</summary>
    public void Repeat(Message? message, ReportReason reason, string? details, DateTimeOffset now)
    {
        if (message?.Id != MessageId)
        {
            throw new ArgumentException("This report is about something else.", nameof(message));
        }

        if (message is { Kind: not MessageKind.Text } or { DeletedAt: not null })
        {
            throw new ArgumentException("Only texts that still exist can be reported.", nameof(message));
        }

        MessageBody = message?.Body;
        Describe(reason, details, now);
    }

    private void Describe(ReportReason reason, string? details, DateTimeOffset now)
    {
        ArgumentOutOfRangeException.ThrowIfGreaterThan(details?.Length ?? 0, DetailsMaxLength, nameof(details));

        Reason = reason;
        Details = details;
        ReportedAt = now;
        Reopen();
    }

    private static void CheckReporter(Guid reporterId, Guid reportedUserId)
    {
        if (reporterId == reportedUserId)
        {
            throw new ArgumentException("Nobody can report themselves.", nameof(reporterId));
        }
    }
}
