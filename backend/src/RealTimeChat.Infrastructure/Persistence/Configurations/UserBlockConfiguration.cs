using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using RealTimeChat.Domain.Users;
using RealTimeChat.Infrastructure.Identity;

namespace RealTimeChat.Infrastructure.Persistence.Configurations;

internal sealed class UserBlockConfiguration : IEntityTypeConfiguration<UserBlock>
{
    public void Configure(EntityTypeBuilder<UserBlock> builder)
    {
        builder.ToTable("user_blocks", table => table.HasCheckConstraint(
            "ck_user_blocks_two_people", "blocker_id <> blocked_id"));
        builder.HasKey(block => new { block.BlockerId, block.BlockedId });

        // Most questions are about both directions.
        builder.HasIndex(block => block.BlockedId);

        builder.HasOne<ApplicationUser>()
            .WithMany()
            .HasForeignKey(block => block.BlockerId)
            .HasConstraintName("fk_user_blocks_users_blocker_id");
        builder.HasOne<ApplicationUser>()
            .WithMany()
            .HasForeignKey(block => block.BlockedId)
            .HasConstraintName("fk_user_blocks_users_blocked_id");
    }
}
