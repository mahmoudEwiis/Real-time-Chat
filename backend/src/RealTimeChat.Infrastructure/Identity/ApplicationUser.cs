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

    public DateTimeOffset CreatedAt { get; private set; }

    public DateTimeOffset? UpdatedAt { get; private set; }
}
