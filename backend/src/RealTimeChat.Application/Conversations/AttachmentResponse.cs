using System.Text.Json.Serialization;
using RealTimeChat.Application.Common;
using RealTimeChat.Domain.Conversations;

namespace RealTimeChat.Application.Conversations;

/// <param name="Id">The attachment.</param>
/// <param name="Kind">Either "image", which can be shown, or "file", which can only be downloaded.</param>
/// <param name="FileName">The name to show and to download it with.</param>
/// <param name="Size">The size in bytes.</param>
/// <param name="Width">The width of an image in pixels, so that its place can be kept free while it loads.</param>
/// <param name="Height">The height of an image in pixels.</param>
public sealed record AttachmentResponse(
    Guid Id,
    [property: JsonConverter(typeof(CamelCaseEnumConverter<AttachmentKind>))] AttachmentKind Kind,
    string FileName,
    long Size,
    int? Width,
    int? Height);
