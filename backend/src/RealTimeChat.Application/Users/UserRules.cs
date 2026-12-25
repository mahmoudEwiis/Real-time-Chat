using FluentValidation;
using RealTimeChat.Application.Common;

namespace RealTimeChat.Application.Users;

public static class UserRules
{
    public const int UserNameMinLength = 3;
    public const int UserNameMaxLength = 30;
    public const int DisplayNameMaxLength = 50;
    public const int BioMaxLength = 300;
    public const int EmailMaxLength = 254;
    public const int PasswordMinLength = 8;
    public const int AvatarMaxBytes = 5 * 1024 * 1024;

    // Hashing cost grows with length, so unbounded passwords would allow cheap denial of service.
    public const int PasswordMaxLength = 128;

    internal static IRuleBuilderOptions<T, string> ValidDisplayName<T>(this IRuleBuilder<T, string> rule) =>
        rule.NotEmpty().MaximumLength(DisplayNameMaxLength).Readable();
}
