namespace RealTimeChat.Domain.Common;

/// <summary>Base type for domain objects that are identified by their id rather than their values.</summary>
public abstract class Entity
{
    // Version 7 ids are time-ordered, which keeps database indexes compact.
    public Guid Id { get; protected init; } = Guid.CreateVersion7();

    public override bool Equals(object? obj) =>
        obj is Entity other && other.GetType() == GetType() && other.Id == Id;

    public override int GetHashCode() => HashCode.Combine(GetType(), Id);
}
