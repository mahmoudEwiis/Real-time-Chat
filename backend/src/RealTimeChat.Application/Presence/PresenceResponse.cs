namespace RealTimeChat.Application.Presence;

/// <param name="IsOnline">Whether the user is connected with at least one device.</param>
/// <param name="LastSeenAt">When an offline user was last connected. Null when they are online or never were.</param>
public sealed record PresenceResponse(bool IsOnline, DateTimeOffset? LastSeenAt);

/// <param name="UserId">The user who came or left.</param>
/// <param name="Presence">Their new presence.</param>
public sealed record PresenceChangedEvent(Guid UserId, PresenceResponse Presence);
