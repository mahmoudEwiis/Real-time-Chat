using RealTimeChat.Domain.Common;

namespace RealTimeChat.Application.Reports;

public static class ReportErrors
{
    public static readonly Error OwnReport =
        Error.Validation("reports.own", "You cannot report yourself or your own messages.");
}
