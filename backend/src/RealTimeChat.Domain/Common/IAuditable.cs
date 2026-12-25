namespace RealTimeChat.Domain.Common;

/// <summary>Marks types whose timestamps are maintained when they are saved.</summary>
public interface IAuditable
{
    DateTimeOffset CreatedAt { get; }

    DateTimeOffset? UpdatedAt { get; }
}
