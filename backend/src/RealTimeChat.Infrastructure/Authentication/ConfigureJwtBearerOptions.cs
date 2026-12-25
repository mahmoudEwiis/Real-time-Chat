using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace RealTimeChat.Infrastructure.Authentication;

/// <summary>Accepts only tokens created by <see cref="JwtAccessTokenIssuer"/>.</summary>
internal sealed class ConfigureJwtBearerOptions(IOptions<JwtOptions> options) : IConfigureNamedOptions<JwtBearerOptions>
{
    public void Configure(string? name, JwtBearerOptions bearer)
    {
        if (name == JwtBearerDefaults.AuthenticationScheme)
        {
            Configure(bearer);
        }
    }

    public void Configure(JwtBearerOptions bearer)
    {
        var settings = options.Value;

        // Keep the claim names as issued instead of mapping them to legacy XML names.
        bearer.MapInboundClaims = false;
        bearer.TokenValidationParameters = new TokenValidationParameters
        {
            ValidIssuer = settings.Issuer,
            ValidAudience = settings.Audience,
            IssuerSigningKey = settings.CreateSecurityKey(),
            ValidateIssuerSigningKey = true,
            ValidAlgorithms = [SecurityAlgorithms.HmacSha256],
            ClockSkew = TimeSpan.FromSeconds(30),
            NameClaimType = JwtRegisteredClaimNames.PreferredUsername,
            RoleClaimType = JwtAccessTokenIssuer.RoleClaim,
        };
    }
}
