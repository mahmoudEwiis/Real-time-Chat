using RealTimeChat.Domain.Common;

namespace RealTimeChat.UnitTests.Domain;

public class ResultTests
{
    private static readonly Error SampleError = Error.NotFound("sample.not_found", "Not found.");

    [Fact]
    public void Value_converts_to_success()
    {
        Result<int> result = 42;

        Assert.True(result.IsSuccess);
        Assert.Equal(42, result.Value);
    }

    [Fact]
    public void Error_converts_to_failure()
    {
        Result<int> result = SampleError;

        Assert.False(result.IsSuccess);
        Assert.Equal(SampleError, result.Error);
    }

    [Fact]
    public void Reading_the_value_of_a_failure_throws()
    {
        Result<int> result = SampleError;

        Assert.Throws<InvalidOperationException>(() => result.Value);
    }
}
