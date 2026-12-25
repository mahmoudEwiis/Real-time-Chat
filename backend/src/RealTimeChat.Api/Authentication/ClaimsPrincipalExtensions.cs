using System.Security.Claims;
using Microsoft.IdentityModel.JsonWebTokens;

namespace RealTimeChat.Api.Authentication;

internal static class ClaimsPrincipalExtensions
{
    public static Guid GetUserId(this ClaimsPrincipal user) => user.GetGuid(JwtRegisteredClaimNames.Sub);

    public static Guid GetSessionId(this ClaimsPrincipal user) => user.GetGuid(JwtRegisteredClaimNames.Sid);

    private static Guid GetGuid(this ClaimsPrincipal user, string claim) =>
        Guid.TryParse(user.FindFirstValue(claim), out var id)
            ? id
            : throw new InvalidOperationException($"The access token has no valid '{claim}' claim.");
}
