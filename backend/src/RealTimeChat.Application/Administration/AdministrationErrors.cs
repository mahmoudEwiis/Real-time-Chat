using RealTimeChat.Domain.Common;

namespace RealTimeChat.Application.Administration;

public static class AdministrationErrors
{
    public static readonly Error ReportNotFound =
        Error.NotFound("administration.report_not_found", "The report does not exist.");

    public static readonly Error CannotSuspendAdministrator =
        Error.Conflict("administration.cannot_suspend_administrator", "Administrators cannot be suspended.");
}
