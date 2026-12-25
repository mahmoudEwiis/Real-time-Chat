using Microsoft.EntityFrameworkCore;
using RealTimeChat.Application.Storage;
using RealTimeChat.Application.Users;
using RealTimeChat.Domain.Common;
using RealTimeChat.Infrastructure.Persistence;

namespace RealTimeChat.Infrastructure.Identity;

internal sealed class AvatarService(ApplicationDbContext dbContext, IFileStorage storage) : IAvatarService
{
    public async Task<Result<UserResponse>> SetAsync(Guid userId, Stream image, CancellationToken cancellationToken)
    {
        await using var avatar = AvatarImage.Create(image);
        if (avatar is null)
        {
            return UserErrors.InvalidAvatar;
        }

        var avatarId = Guid.NewGuid();
        await storage.SaveAsync(GetKey(avatarId), avatar, cancellationToken);

        return await ReplaceAsync(userId, avatarId, cancellationToken);
    }

    public Task<Result<UserResponse>> RemoveAsync(Guid userId, CancellationToken cancellationToken) =>
        ReplaceAsync(userId, avatarId: null, cancellationToken);

    public Task<Stream?> OpenAsync(Guid avatarId, CancellationToken cancellationToken) =>
        storage.OpenReadAsync(GetKey(avatarId), cancellationToken);

    private async Task<Result<UserResponse>> ReplaceAsync(Guid userId, Guid? avatarId, CancellationToken cancellationToken)
    {
        var user = await dbContext.Users.SingleOrDefaultAsync(user => user.Id == userId, cancellationToken);
        if (user is null)
        {
            return UserErrors.NotFound;
        }

        var previousId = user.AvatarId;
        user.AvatarId = avatarId;
        await dbContext.SaveChangesAsync(cancellationToken);

        // Delete last: a leftover file is harmless, but a profile must never point to a missing one.
        if (previousId is not null)
        {
            await storage.DeleteAsync(GetKey(previousId.Value), cancellationToken);
        }

        return user.ToResponse();
    }

    private static string GetKey(Guid avatarId) => $"avatars/{avatarId:N}.webp";
}
