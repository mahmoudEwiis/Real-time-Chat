using RealTimeChat.Application.Users;
using RealTimeChat.Domain.Common;

namespace RealTimeChat.Application.Authentication;

public interface IAuthService
{
    Task<Result<UserResponse>> RegisterAsync(RegisterRequest request, CancellationToken cancellationToken);

    Task<Result<AuthTokens>> LoginAsync(LoginRequest request, string? userAgent, CancellationToken cancellationToken);

    Task<Result<AuthTokens>> RefreshAsync(string? refreshToken, CancellationToken cancellationToken);
}
