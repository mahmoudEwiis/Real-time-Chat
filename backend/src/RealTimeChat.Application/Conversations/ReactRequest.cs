using FluentValidation;
using RealTimeChat.Domain.Conversations;

namespace RealTimeChat.Application.Conversations;

/// <param name="Emoji">One of 👍 ❤️ 😂 😮 😢 🙏.</param>
public sealed record ReactRequest(string Emoji);

internal sealed class ReactRequestValidator : AbstractValidator<ReactRequest>
{
    public ReactRequestValidator() =>
        RuleFor(request => request.Emoji)
            .Must(emoji => MessageReaction.Emojis.Contains(emoji))
            .WithMessage($"The reaction must be one of {string.Join(' ', MessageReaction.Emojis)}.");
}
