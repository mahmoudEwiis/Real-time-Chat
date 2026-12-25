using RealTimeChat.Application.Common;
using RealTimeChat.Domain.Common;

namespace RealTimeChat.Application.Conversations;

public interface IMessageSearchService
{
    /// <summary>
    /// Finds texts that the user can see, from the newest to the oldest. It ignores case, and
    /// different ways to write the same Arabic word.
    /// </summary>
    Task<Result<CursorPage<FoundMessageResponse>>> SearchAsync(
        Guid userId,
        SearchMessagesRequest request,
        CancellationToken cancellationToken);
}
