using RealTimeChat.Domain.Common;

namespace RealTimeChat.Application.Conversations;

public static class MessageErrors
{
    public static readonly Error ClientIdReused =
        Error.Conflict("messages.client_id_reused", "This client id already belongs to a different message.");
}
