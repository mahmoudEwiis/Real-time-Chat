using System.Reflection;

namespace RealTimeChat.UnitTests;

public class LayerDependencyTests
{
    [Theory]
    [InlineData("RealTimeChat.Domain", "RealTimeChat.Application")]
    [InlineData("RealTimeChat.Domain", "RealTimeChat.Infrastructure")]
    [InlineData("RealTimeChat.Domain", "Microsoft.EntityFrameworkCore")]
    [InlineData("RealTimeChat.Domain", "Microsoft.AspNetCore")]
    [InlineData("RealTimeChat.Application", "RealTimeChat.Infrastructure")]
    [InlineData("RealTimeChat.Application", "Microsoft.AspNetCore")]
    public void Layer_does_not_reference_outer_dependency(string layer, string forbiddenPrefix)
    {
        var references = Assembly.Load(layer).GetReferencedAssemblies();

        Assert.DoesNotContain(
            references,
            reference => reference.Name!.StartsWith(forbiddenPrefix, StringComparison.Ordinal));
    }
}
