using RealTimeChat.Domain.Common;

namespace RealTimeChat.Application.Reports;

/// <summary>
/// Brings messages and people to the attention of the administrators. The reported person is not
/// told. Reporting the same thing again replaces what the user said about it before.
/// </summary>
public interface IReportService
{
    /// <summary>Reports a message that the user can see. The administrators get a copy of its text.</summary>
    Task<Result> ReportMessageAsync(
        Guid userId,
        Guid messageId,
        ReportRequest request,
        CancellationToken cancellationToken);

    Task<Result> ReportUserAsync(
        Guid userId,
        Guid reportedUserId,
        ReportRequest request,
        CancellationToken cancellationToken);
}
