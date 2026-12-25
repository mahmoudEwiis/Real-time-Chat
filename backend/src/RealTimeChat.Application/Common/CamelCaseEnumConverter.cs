using System.Text.Json;
using System.Text.Json.Serialization;

namespace RealTimeChat.Application.Common;

/// <summary>Writes an enum as text like "admin". Numbers are refused, because their meaning could change.</summary>
public sealed class CamelCaseEnumConverter<TEnum>()
    : JsonStringEnumConverter<TEnum>(JsonNamingPolicy.CamelCase, allowIntegerValues: false)
    where TEnum : struct, Enum;
