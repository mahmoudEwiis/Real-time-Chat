using RealTimeChat.Domain.Common;

namespace RealTimeChat.Application.Conversations;

public static class GroupErrors
{
    public static readonly Error NeedsMembers =
        Error.Validation("groups.needs_members", "Choose at least one other person.");
}
