using RealTimeChat.Domain.Common;

namespace RealTimeChat.Application.Users;

public interface IAvatarService
{
    Task<Result<UserResponse>> SetAsync(Guid userId, Stream image, CancellationToken cancellationToken);

    Task<Result<UserResponse>> RemoveAsync(Guid userId, CancellationToken cancellationToken);

    /// <summary>Opens an avatar as WebP, or returns null when it does not exist.</summary>
    Task<Stream?> OpenAsync(Guid avatarId, CancellationToken cancellationToken);
}
