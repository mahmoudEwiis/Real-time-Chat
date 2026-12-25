using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using RealTimeChat.Domain.Authentication;
using RealTimeChat.Infrastructure.Identity;

namespace RealTimeChat.Infrastructure.Persistence.Configurations;

internal sealed class UserSessionConfiguration : IEntityTypeConfiguration<UserSession>
{
    private const int Sha256HexLength = 64;

    public void Configure(EntityTypeBuilder<UserSession> builder)
    {
        builder.ToTable("user_sessions");
        builder.Property(session => session.Id).ValueGeneratedNever();
        builder.Property(session => session.PreviousTokenHash).HasMaxLength(Sha256HexLength);
        builder.Property(session => session.UserAgent).HasMaxLength(UserSession.UserAgentMaxLength);

        // Only one of several simultaneous refreshes, or a revocation, can win.
        builder.Property(session => session.TokenHash).HasMaxLength(Sha256HexLength).IsConcurrencyToken();
        builder.Property(session => session.RevokedAt).IsConcurrencyToken();

        builder.HasOne<ApplicationUser>().WithMany().HasForeignKey(session => session.UserId);
    }
}
