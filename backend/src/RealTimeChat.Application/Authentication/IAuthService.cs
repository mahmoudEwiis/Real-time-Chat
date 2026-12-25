using RealTimeChat.Application.Users;
using RealTimeChat.Domain.Common;

namespace RealTimeChat.Application.Authentication;

public interface IAuthService
{
    Task<Result<UserResponse>> RegisterAsync(RegisterRequest request, CancellationToken cancellationToken);

    Task<Result<LoginResponse>> LoginAsync(LoginRequest request, CancellationToken cancellationToken);
}
