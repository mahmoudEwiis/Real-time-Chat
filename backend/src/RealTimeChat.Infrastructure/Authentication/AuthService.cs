using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using RealTimeChat.Application.Administration;
using RealTimeChat.Application.Authentication;
using RealTimeChat.Application.Users;
using RealTimeChat.Domain.Common;
using RealTimeChat.Infrastructure.Identity;
using RealTimeChat.Infrastructure.Persistence.Configurations;

namespace RealTimeChat.Infrastructure.Authentication;

internal sealed class AuthService(
    UserManager<ApplicationUser> userManager,
    IPasswordHasher<ApplicationUser> passwordHasher,
    IAccessTokenIssuer accessTokenIssuer,
    SessionService sessions) : IAuthService
{
    private static string? _unknownUserHash;

    public async Task<Result<UserResponse>> RegisterAsync(RegisterRequest request, CancellationToken cancellationToken)
    {
        var user = new ApplicationUser
        {
            UserName = request.UserName,
            Email = request.Email.Trim(),
            DisplayName = request.DisplayName.Trim(),
        };

        IdentityResult result;
        try
        {
            result = await userManager.CreateAsync(user, request.Password);
        }
        catch (DbUpdateException exception) when (GetDuplicateError(exception) is not null)
        {
            // Another request registered the same name or email after Identity checked them.
            return GetDuplicateError(exception)!;
        }

        return result.Succeeded ? user.ToResponse() : ToError(result);
    }

    public async Task<Result<AuthTokens>> LoginAsync(
        LoginRequest request,
        string? userAgent,
        CancellationToken cancellationToken)
    {
        // User names cannot contain "@", so the two kinds of login never overlap.
        var user = request.Login.Contains('@', StringComparison.Ordinal)
            ? await userManager.FindByEmailAsync(request.Login.Trim())
            : await userManager.FindByNameAsync(request.Login.Trim());

        if (user is null)
        {
            SimulatePasswordCheck(request.Password);
            return AuthErrors.InvalidCredentials;
        }

        if (await userManager.IsLockedOutAsync(user))
        {
            return AuthErrors.LockedOut;
        }

        if (!await userManager.CheckPasswordAsync(user, request.Password))
        {
            await userManager.AccessFailedAsync(user);
            return AuthErrors.InvalidCredentials;
        }

        // Only after the password, so that nobody else learns about it.
        if (user.SuspendedAt is not null)
        {
            return AuthErrors.Suspended;
        }

        await userManager.ResetAccessFailedCountAsync(user);

        var refreshToken = await sessions.StartAsync(user.Id, userAgent, cancellationToken);
        return await CreateTokensAsync(user, refreshToken);
    }

    public async Task<Result<AuthTokens>> RefreshAsync(string? refreshToken, CancellationToken cancellationToken)
    {
        var rotation = await sessions.RotateAsync(refreshToken, cancellationToken);
        if (!rotation.IsSuccess)
        {
            return rotation.Error;
        }

        var user = await userManager.FindByIdAsync(rotation.Value.UserId.ToString());

        return user is null or { SuspendedAt: not null } ? AuthErrors.InvalidRefreshToken : await CreateTokensAsync(user, rotation.Value);
    }

    private async Task<AuthTokens> CreateTokensAsync(ApplicationUser user, IssuedRefreshToken refreshToken)
    {
        var roles = await userManager.GetRolesAsync(user);
        var accessToken = accessTokenIssuer.Issue(user.Id, refreshToken.SessionId, user.UserName!, roles);

        return new AuthTokens(
            new LoginResponse(
                accessToken.Value,
                accessToken.ExpiresAt,
                roles.Contains(Roles.Administrator),
                user.ToResponse()),
            refreshToken.Value,
            refreshToken.ExpiresAt);
    }

    // Takes as long as a real check, so response times do not reveal which accounts exist.
    private void SimulatePasswordCheck(string password)
    {
        var nobody = new ApplicationUser { DisplayName = string.Empty };
        _unknownUserHash ??= passwordHasher.HashPassword(nobody, Guid.NewGuid().ToString());
        passwordHasher.VerifyHashedPassword(nobody, _unknownUserHash, password);
    }

    private static Error? GetDuplicateError(DbUpdateException exception) =>
        exception.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation } postgres
            ? postgres.ConstraintName switch
            {
                IdentityConfiguration.EmailIndex => AuthErrors.EmailTaken,
                IdentityConfiguration.UserNameIndex => AuthErrors.UserNameTaken,
                _ => null,
            }
            : null;

    private static Error ToError(IdentityResult result)
    {
        var codes = result.Errors.Select(error => error.Code).ToHashSet();

        if (codes.Contains(nameof(IdentityErrorDescriber.DuplicateUserName)))
        {
            return AuthErrors.UserNameTaken;
        }

        if (codes.Contains(nameof(IdentityErrorDescriber.DuplicateEmail)))
        {
            return AuthErrors.EmailTaken;
        }

        // Request validation is at least as strict as Identity, so this means the two went out of sync.
        throw new InvalidOperationException($"Identity rejected a validated request: {string.Join(", ", codes)}.");
    }
}
