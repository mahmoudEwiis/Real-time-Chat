using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using RealTimeChat.Application.Authentication;
using RealTimeChat.Application.Users;
using RealTimeChat.Domain.Common;
using RealTimeChat.Infrastructure.Identity;
using RealTimeChat.Infrastructure.Persistence.Configurations;

namespace RealTimeChat.Infrastructure.Authentication;

internal sealed class AuthService(
    UserManager<ApplicationUser> userManager,
    IPasswordHasher<ApplicationUser> passwordHasher,
    IAccessTokenIssuer accessTokenIssuer) : IAuthService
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

    public async Task<Result<LoginResponse>> LoginAsync(LoginRequest request, CancellationToken cancellationToken)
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

        await userManager.ResetAccessFailedCountAsync(user);

        var roles = await userManager.GetRolesAsync(user);
        var token = accessTokenIssuer.Issue(user.Id, user.UserName!, roles);

        return new LoginResponse(token.Value, token.ExpiresAt, user.ToResponse());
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
