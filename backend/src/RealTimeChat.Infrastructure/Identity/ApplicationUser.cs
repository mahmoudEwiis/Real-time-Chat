using Microsoft.AspNetCore.Identity;
using RealTimeChat.Domain.Common;

namespace RealTimeChat.Infrastructure.Identity;

public sealed class ApplicationUser : IdentityUser<Guid>, IAuditable
{
    public ApplicationUser() => Id = Guid.CreateVersion7();

    public required string DisplayName { get; set; }

    public string? Bio { get; set; }

    /// <summary>Changes with every upload, so avatar URLs can be cached forever.</summary>
    public Guid? AvatarId { get; set; }

    /// <summary>When the user was last connected. Only up to date while they are offline.</summary>
    public DateTimeOffset? LastSeenAt { get; set; }

    /// <summary>Set while an administrator keeps the user from signing in.</summary>
    public DateTimeOffset? SuspendedAt { get; set; }

    public DateTimeOffset CreatedAt { get; private set; }

    public DateTimeOffset? UpdatedAt { get; private set; }
}
