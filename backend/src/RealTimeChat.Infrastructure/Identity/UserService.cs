using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using RealTimeChat.Application.Users;
using RealTimeChat.Domain.Common;
using RealTimeChat.Infrastructure.Persistence;

namespace RealTimeChat.Infrastructure.Identity;

internal sealed class UserService(ApplicationDbContext dbContext, ILookupNormalizer normalizer) : IUserService
{
    public async Task<Result<UserResponse>> GetAccountAsync(Guid userId, CancellationToken cancellationToken)
    {
        var user = await dbContext.Users.AsNoTracking()
            .SingleOrDefaultAsync(user => user.Id == userId, cancellationToken);

        return user is null ? UserErrors.NotFound : user.ToResponse();
    }

    public async Task<Result<UserResponse>> UpdateProfileAsync(
        Guid userId,
        UpdateProfileRequest request,
        CancellationToken cancellationToken)
    {
        var user = await dbContext.Users.SingleOrDefaultAsync(user => user.Id == userId, cancellationToken);
        if (user is null)
        {
            return UserErrors.NotFound;
        }

        user.DisplayName = request.DisplayName.Trim();
        user.Bio = string.IsNullOrWhiteSpace(request.Bio) ? null : request.Bio.Trim();
        await dbContext.SaveChangesAsync(cancellationToken);

        return user.ToResponse();
    }

    public async Task<Result<UserProfileResponse>> GetProfileAsync(string userName, CancellationToken cancellationToken)
    {
        var normalizedName = normalizer.NormalizeName(userName);
        var profile = await dbContext.Users
            .Where(user => user.NormalizedUserName == normalizedName)
            .Select(UserMappings.ToProfile)
            .SingleOrDefaultAsync(cancellationToken);

        return profile is null ? UserErrors.NotFound : profile;
    }
}
