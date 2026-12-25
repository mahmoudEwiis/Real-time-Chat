using FluentValidation;
using RealTimeChat.Domain.Conversations;

namespace RealTimeChat.Application.Conversations;

/// <summary>Rules that a text has to follow when it is sent and when it is edited.</summary>
internal static class MessageRules
{
    public static IRuleBuilderOptions<T, string> ValidBody<T>(this IRuleBuilder<T, string> rule) =>
        rule.NotEmpty().MaximumLength(Message.BodyMaxLength);
}
