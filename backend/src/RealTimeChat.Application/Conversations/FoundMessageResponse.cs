using RealTimeChat.Application.Users;

namespace RealTimeChat.Application.Conversations;

/// <summary>A message that matches a search, and where it was sent.</summary>
/// <param name="Message">The message.</param>
/// <param name="GroupName">The name of the group. Null for a direct conversation.</param>
/// <param name="Partner">The other person of a direct conversation. Null for a group.</param>
public sealed record FoundMessageResponse(MessageResponse Message, string? GroupName, UserProfileResponse? Partner);
