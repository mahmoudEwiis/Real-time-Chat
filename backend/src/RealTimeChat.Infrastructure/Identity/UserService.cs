using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using RealTimeChat.Application.Common;
using RealTimeChat.Application.Users;
using RealTimeChat.Domain.Common;
using RealTimeChat.Infrastructure.Persistence;

namespace RealTimeChat.Infrastructure.Identity;

internal sealed class UserService(ApplicationDbContext dbContext, ILookupNormalizer normalizer) : IUserService
{
    private const string LikeEscape = "\\";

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

    public async Task<CursorPage<UserProfileResponse>> SearchAsync(
        Guid currentUserId,
        SearchUsersRequest request,
        CancellationToken cancellationToken)
    {
        var pattern = $"%{EscapeLikePattern(request.Query.Trim())}%";
        var users = dbContext.Users.Where(user => user.Id != currentUserId
            && (EF.Functions.ILike(user.UserName!, pattern, LikeEscape)
                || EF.Functions.ILike(user.DisplayName, pattern, LikeEscape)));

        if (request.Cursor is not null)
        {
            var lastName = normalizer.NormalizeName(request.Cursor);
#pragma warning disable CA1309 // Translated to SQL, where the database collation applies to both the filter and the order.
            users = users.Where(user => string.Compare(user.NormalizedUserName, lastName) > 0);
#pragma warning restore CA1309
        }

        // One extra row tells whether there is another page.
        var items = await users
            .OrderBy(user => user.NormalizedUserName)
            .Take(request.Limit + 1)
            .Select(UserMappings.ToProfile)
            .ToListAsync(cancellationToken);

        if (items.Count <= request.Limit)
        {
            return new CursorPage<UserProfileResponse>(items, NextCursor: null);
        }

        items.RemoveAt(request.Limit);
        return new CursorPage<UserProfileResponse>(items, items[^1].UserName);
    }

    // Treats "%" and "_" as ordinary characters; user names often contain underscores.
    private static string EscapeLikePattern(string text) => text
        .Replace(LikeEscape, LikeEscape + LikeEscape, StringComparison.Ordinal)
        .Replace("%", LikeEscape + "%", StringComparison.Ordinal)
        .Replace("_", LikeEscape + "_", StringComparison.Ordinal);
}
