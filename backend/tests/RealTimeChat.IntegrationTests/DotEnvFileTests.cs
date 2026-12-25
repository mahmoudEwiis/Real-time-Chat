using RealTimeChat.Api.Configuration;

namespace RealTimeChat.IntegrationTests;

public sealed class DotEnvFileTests
{
    [Theory]
    [InlineData("NAME=value", "value")]
    [InlineData("  NAME = value  ", "value")]
    [InlineData("NAME=Host=localhost;Password=a#b", "Host=localhost;Password=a#b")]
    [InlineData("NAME=\" quoted \"", " quoted ")]
    [InlineData("NAME='quoted'", "quoted")]
    [InlineData("NAME=\"", "\"")]
    public void Reads_a_setting(string line, string expected)
    {
        var setting = Assert.Single(DotEnvFile.Parse([line]));

        Assert.Equal("NAME", setting.Key);
        Assert.Equal(expected, setting.Value);
    }

    [Theory]
    [InlineData("")]
    [InlineData("# NAME=value")]
    [InlineData("NAME")]
    [InlineData("=value")]
    [InlineData("NAME=")]
    [InlineData("NAME=\"\"")]
    public void Skips_a_line_without_a_setting(string line) => Assert.Empty(DotEnvFile.Parse([line]));
}
