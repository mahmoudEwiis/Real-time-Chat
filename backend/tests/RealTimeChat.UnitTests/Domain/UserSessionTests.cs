using RealTimeChat.Domain.Authentication;

namespace RealTimeChat.UnitTests.Domain;

public class UserSessionTests
{
    private static readonly DateTimeOffset Now = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);
    private static readonly TimeSpan Lifetime = TimeSpan.FromDays(30);

    private readonly UserSession _session = UserSession.Start(Guid.NewGuid(), Guid.NewGuid(), "first", "agent", Now, Lifetime);

    [Fact]
    public void Current_token_is_valid_until_the_session_expires()
    {
        Assert.Equal(RefreshTokenStatus.Valid, _session.Check("first", Now + Lifetime - TimeSpan.FromSeconds(1)));
        Assert.Equal(RefreshTokenStatus.Inactive, _session.Check("first", Now + Lifetime));
    }

    [Fact]
    public void Rotation_extends_the_session()
    {
        var later = Now.AddDays(20);

        _session.Rotate("second", later, Lifetime);

        Assert.Equal(RefreshTokenStatus.Valid, _session.Check("second", Now.AddDays(45)));
    }

    [Theory]
    [InlineData(10, RefreshTokenStatus.JustRotated)]
    [InlineData(11, RefreshTokenStatus.Reused)]
    public void Previous_token_is_tolerated_only_during_the_grace_period(int seconds, RefreshTokenStatus expected)
    {
        _session.Rotate("second", Now, Lifetime);

        Assert.Equal(expected, _session.Check("first", Now.AddSeconds(seconds)));
    }

    [Fact]
    public void Older_token_counts_as_reuse_immediately()
    {
        _session.Rotate("second", Now, Lifetime);
        _session.Rotate("third", Now, Lifetime);

        Assert.Equal(RefreshTokenStatus.Reused, _session.Check("first", Now));
    }

    [Fact]
    public void Long_user_agent_is_truncated()
    {
        var session = UserSession.Start(Guid.NewGuid(), Guid.NewGuid(), "hash", new string('a', 1000), Now, Lifetime);

        Assert.Equal(UserSession.UserAgentMaxLength, session.UserAgent!.Length);
    }
}
