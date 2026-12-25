using System.Text.Json.Serialization;
using FluentValidation;
using RealTimeChat.Application.Common;
using RealTimeChat.Domain.Conversations;

namespace RealTimeChat.Application.Conversations;

/// <param name="Role">Either "admin" or "member".</param>
public sealed record ChangeRoleRequest(
    [property: JsonConverter(typeof(CamelCaseEnumConverter<MemberRole>))] MemberRole? Role);

internal sealed class ChangeRoleRequestValidator : AbstractValidator<ChangeRoleRequest>
{
    public ChangeRoleRequestValidator() =>
        RuleFor(request => request.Role)
            .NotNull()
            .NotEqual(MemberRole.Owner)
            .WithMessage("Choose admin or member.");
}
