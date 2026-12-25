using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using RealTimeChat.Application.Authentication;
using RealTimeChat.Application.Users;
using RealTimeChat.Domain.Common;
using RealTimeChat.Infrastructure.Identity;
using RealTimeChat.Infrastructure.Persistence.Configurations;

namespace RealTimeChat.Infrastructure.Authentication;

internal sealed class AuthService(UserManager<ApplicationUser> userManager) : IAuthService
{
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
