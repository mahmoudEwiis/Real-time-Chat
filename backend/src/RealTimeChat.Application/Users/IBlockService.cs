using RealTimeChat.Domain.Common;

namespace RealTimeChat.Application.Users;

/// <summary>
/// While one person blocks another, neither can write to the other directly, find the other, add
/// the other to a group, or see whether the other is online. Groups that they share stay as they are.
/// </summary>
public interface IBlockService
{
    /// <summary>Lists the people whom the user has blocked, the latest first.</summary>
    Task<IReadOnlyList<UserProfileResponse>> ListAsync(Guid userId, CancellationToken cancellationToken);

    /// <summary>Safe to repeat.</summary>
    Task<Result> BlockAsync(Guid userId, Guid otherUserId, CancellationToken cancellationToken);

    /// <summary>Safe to repeat, also for people who are not blocked.</summary>
    Task UnblockAsync(Guid userId, Guid otherUserId, CancellationToken cancellationToken);
}
