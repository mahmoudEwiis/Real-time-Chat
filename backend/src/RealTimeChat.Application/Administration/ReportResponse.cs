using System.Text.Json.Serialization;
using RealTimeChat.Application.Common;
using RealTimeChat.Application.Users;
using RealTimeChat.Domain.Reports;

namespace RealTimeChat.Application.Administration;

/// <summary>
/// A report as administrators see it. It has no message when it is about the person, and no
/// resolution while nobody has handled it.
/// </summary>
public sealed record ReportResponse(
    Guid Id,
    [property: JsonConverter(typeof(CamelCaseEnumConverter<ReportReason>))] ReportReason Reason,
    string? Details,
    DateTimeOffset ReportedAt,
    UserProfileResponse Reporter,
    ReportedUserResponse ReportedUser,
    ReportedMessageResponse? Message,
    ReportResolutionResponse? Resolution);

/// <summary>The open reports are those about this user and about their messages.</summary>
public sealed record ReportedUserResponse(
    UserProfileResponse Profile,
    DateTimeOffset? SuspendedAt,
    int OpenReports);

/// <summary>What the message said when it was reported. Empty if it only had attachments.</summary>
public sealed record ReportedMessageResponse(Guid Id, string Body);

/// <summary>When it was handled, and the user name of the administrator who did it.</summary>
public sealed record ReportResolutionResponse(DateTimeOffset ResolvedAt, string ResolvedBy);
