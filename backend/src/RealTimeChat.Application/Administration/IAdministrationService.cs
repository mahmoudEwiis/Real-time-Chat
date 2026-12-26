using RealTimeChat.Application.Common;
using RealTimeChat.Domain.Common;

namespace RealTimeChat.Application.Administration;

/// <summary>What administrators can do. Whoever calls this has checked that the user is one.</summary>
public interface IAdministrationService
{
    /// <summary>The latest reports first.</summary>
    Task<CursorPage<ReportResponse>> ListReportsAsync(ListReportsRequest request, CancellationToken cancellationToken);

    /// <summary>Marks a report as done. It opens again when its reporter repeats it.</summary>
    Task<Result> ResolveReportAsync(Guid administratorId, Guid reportId, CancellationToken cancellationToken);

    Task<Result> ReopenReportAsync(Guid reportId, CancellationToken cancellationToken);

    /// <summary>Signs a user out everywhere, and keeps them from signing in. Their messages stay.</summary>
    Task<Result> SuspendUserAsync(Guid administratorId, Guid userId, CancellationToken cancellationToken);

    Task<Result> EndSuspensionAsync(Guid administratorId, Guid userId, CancellationToken cancellationToken);
}
