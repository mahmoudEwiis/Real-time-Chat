using System.Text.Json.Serialization;
using RealTimeChat.Application.Common;
using RealTimeChat.Application.Users;
using RealTimeChat.Domain.Conversations;

namespace RealTimeChat.Application.Conversations;

/// <param name="User">Who it is.</param>
/// <param name="Role">What they may do: "member", "admin" or "owner".</param>
/// <param name="JoinedAt">When they became a member.</param>
public sealed record GroupMemberResponse(
    UserProfileResponse User,
    [property: JsonConverter(typeof(CamelCaseEnumConverter<MemberRole>))] MemberRole Role,
    DateTimeOffset JoinedAt);
