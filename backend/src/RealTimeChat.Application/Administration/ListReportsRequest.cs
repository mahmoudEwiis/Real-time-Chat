using FluentValidation;
using RealTimeChat.Application.Common;

namespace RealTimeChat.Application.Administration;

public enum ReportStatus
{
    Open,
    Resolved,
}

/// <param name="Status">"open" or "resolved".</param>
/// <param name="Cursor">The cursor of the previous page.</param>
/// <param name="Limit">The page size.</param>
public sealed record ListReportsRequest(
    ReportStatus Status = ReportStatus.Open,
    string? Cursor = null,
    int Limit = 30);

internal sealed class ListReportsRequestValidator : AbstractValidator<ListReportsRequest>
{
    public ListReportsRequestValidator()
    {
        RuleFor(request => request.Status).IsInEnum();
        RuleFor(request => request.Cursor)
            .Must(cursor => cursor is null || TimeCursor.TryParse(cursor, out _))
            .WithMessage("Use the cursor of the previous page.");
        RuleFor(request => request.Limit).InclusiveBetween(1, 50);
    }
}
