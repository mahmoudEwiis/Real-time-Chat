using System.Text.Json.Serialization;
using FluentValidation;
using RealTimeChat.Application.Common;
using RealTimeChat.Domain.Reports;

namespace RealTimeChat.Application.Reports;

/// <param name="Reason">One of "spam", "harassment", "inappropriate", "impersonation" or "other".</param>
/// <param name="Details">What the administrators should know about it. Optional.</param>
public sealed record ReportRequest(
    [property: JsonConverter(typeof(CamelCaseEnumConverter<ReportReason>))] ReportReason? Reason,
    string? Details = null);

internal sealed class ReportRequestValidator : AbstractValidator<ReportRequest>
{
    public ReportRequestValidator()
    {
        RuleFor(request => request.Reason).NotNull();
        RuleFor(request => request.Details).MaximumLength(Report.DetailsMaxLength);
    }
}
