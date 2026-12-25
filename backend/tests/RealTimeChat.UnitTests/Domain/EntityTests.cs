using RealTimeChat.Domain.Common;

namespace RealTimeChat.UnitTests.Domain;

public class EntityTests
{
    [Fact]
    public void New_entities_have_distinct_ids()
    {
        Assert.NotEqual(new Sample().Id, new Sample().Id);
    }

    [Fact]
    public void Entities_of_the_same_type_and_id_are_equal()
    {
        var id = Guid.CreateVersion7();

        Assert.Equal(new Sample(id), new Sample(id));
        Assert.Equal(new Sample(id).GetHashCode(), new Sample(id).GetHashCode());
    }

    [Fact]
    public void Entities_of_different_types_are_not_equal()
    {
        var id = Guid.CreateVersion7();

        Assert.False(new Sample(id).Equals(new OtherSample(id)));
    }

    private sealed class Sample : Entity
    {
        public Sample()
        {
        }

        public Sample(Guid id) => Id = id;
    }

    private sealed class OtherSample : Entity
    {
        public OtherSample(Guid id) => Id = id;
    }
}
