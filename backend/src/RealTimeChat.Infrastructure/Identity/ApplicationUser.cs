using Microsoft.AspNetCore.Identity;
using RealTimeChat.Domain.Common;

namespace RealTimeChat.Infrastructure.Identity;

public sealed class ApplicationUser : IdentityUser<Guid>, IAuditable
{
    public const int DisplayNameMaxLength = 50;
    public const int BioMaxLength = 300;

    public ApplicationUser() => Id = Guid.CreateVersion7();

    public required string DisplayName { get; set; }

    public string? Bio { get; set; }

    public DateTimeOffset CreatedAt { get; private set; }

    public DateTimeOffset? UpdatedAt { get; private set; }
}
