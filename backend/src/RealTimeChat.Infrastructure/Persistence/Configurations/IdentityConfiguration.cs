using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using RealTimeChat.Application.Users;
using RealTimeChat.Infrastructure.Identity;

namespace RealTimeChat.Infrastructure.Persistence.Configurations;

/// <summary>Renames the Identity tables and enforces unique emails in the database.</summary>
internal sealed class IdentityConfiguration :
    IEntityTypeConfiguration<ApplicationUser>,
    IEntityTypeConfiguration<IdentityRole<Guid>>,
    IEntityTypeConfiguration<IdentityUserRole<Guid>>,
    IEntityTypeConfiguration<IdentityUserClaim<Guid>>,
    IEntityTypeConfiguration<IdentityRoleClaim<Guid>>,
    IEntityTypeConfiguration<IdentityUserLogin<Guid>>,
    IEntityTypeConfiguration<IdentityUserToken<Guid>>
{
    public const string EmailIndex = "ix_users_normalized_email";
    public const string UserNameIndex = "ix_users_normalized_user_name";

    public void Configure(EntityTypeBuilder<ApplicationUser> builder)
    {
        builder.ToTable("users");
        builder.Property(user => user.DisplayName).HasMaxLength(UserRules.DisplayNameMaxLength);
        builder.Property(user => user.Bio).HasMaxLength(UserRules.BioMaxLength);

        // Trigram indexes make searching for a part of a name fast.
        builder.HasIndex(user => user.UserName).HasMethod("gin").HasOperators("gin_trgm_ops");
        builder.HasIndex(user => user.DisplayName).HasMethod("gin").HasOperators("gin_trgm_ops");

        // Identity only checks email uniqueness in code, which concurrent registrations can bypass.
        builder.HasIndex(user => user.NormalizedEmail).HasDatabaseName(EmailIndex).IsUnique();
        builder.HasIndex(user => user.NormalizedUserName).HasDatabaseName(UserNameIndex).IsUnique();
    }

    public void Configure(EntityTypeBuilder<IdentityRole<Guid>> builder)
    {
        builder.ToTable("roles");
        builder.HasIndex(role => role.NormalizedName).HasDatabaseName("ix_roles_normalized_name").IsUnique();
    }

    public void Configure(EntityTypeBuilder<IdentityUserRole<Guid>> builder) => builder.ToTable("user_roles");

    public void Configure(EntityTypeBuilder<IdentityUserClaim<Guid>> builder) => builder.ToTable("user_claims");

    public void Configure(EntityTypeBuilder<IdentityRoleClaim<Guid>> builder) => builder.ToTable("role_claims");

    public void Configure(EntityTypeBuilder<IdentityUserLogin<Guid>> builder) => builder.ToTable("user_logins");

    public void Configure(EntityTypeBuilder<IdentityUserToken<Guid>> builder) => builder.ToTable("user_tokens");
}
