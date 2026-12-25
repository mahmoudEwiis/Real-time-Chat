using FluentValidation;
using RealTimeChat.Application.Common;
using RealTimeChat.Domain.Conversations;

namespace RealTimeChat.Application.Conversations;

internal static class GroupRules
{
    private const int MaxOthers = Conversation.GroupMaxMembers - 1;

    public static IRuleBuilderOptions<T, string> ValidGroupName<T>(this IRuleBuilder<T, string> rule) =>
        rule.NotEmpty().MaximumLength(Conversation.GroupNameMaxLength).Readable();

    public static IRuleBuilderOptions<T, IReadOnlyList<Guid>> ValidMemberIds<T>(
        this IRuleBuilder<T, IReadOnlyList<Guid>> rule) =>
        rule.NotEmpty()
            .Must(ids => ids is null || ids.Count <= MaxOthers)
            .WithMessage($"Choose up to {MaxOthers} people.");
}
