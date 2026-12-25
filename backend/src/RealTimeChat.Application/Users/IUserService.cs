using RealTimeChat.Domain.Common;

namespace RealTimeChat.Application.Users;

public interface IUserService
{
    Task<Result<UserResponse>> GetAccountAsync(Guid userId, CancellationToken cancellationToken);

    Task<Result<UserResponse>> UpdateProfileAsync(
        Guid userId,
        UpdateProfileRequest request,
        CancellationToken cancellationToken);

    Task<Result<UserProfileResponse>> GetProfileAsync(string userName, CancellationToken cancellationToken);
}
