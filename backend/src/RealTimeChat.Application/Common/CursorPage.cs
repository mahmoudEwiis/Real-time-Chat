namespace RealTimeChat.Application.Common;

/// <summary>One page of results. Pass the cursor to get the next page; it is null on the last one.</summary>
public sealed record CursorPage<T>(IReadOnlyList<T> Items, string? NextCursor);
