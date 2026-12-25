using System.Net;
using System.Net.Http.Json;
using RealTimeChat.Application.Common;
using RealTimeChat.Application.Users;
using RealTimeChat.IntegrationTests.Auth;

namespace RealTimeChat.IntegrationTests.Users;

public class UserSearchTests(DatabaseApiFactory factory)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Finds_users_by_part_of_either_name_ignoring_case()
    {
        using var client = await SignedInClient.CreateAsync(factory);
        var tag = NewTag();
        var byUserName = await RegisterAsync(client, $"x{tag}x", "Someone");
        var byDisplayName = await RegisterAsync(client, NewTag(), $"منى {tag} علي");

        var page = await SearchAsync(client, tag.ToUpperInvariant());

        Assert.Equal(
            new[] { byUserName, byDisplayName }.Order(StringComparer.Ordinal),
            page.Items.Select(user => user.UserName).Order(StringComparer.Ordinal));
        Assert.Null(page.NextCursor);
    }

    [Fact]
    public async Task Finds_users_by_arabic_name()
    {
        using var client = await SignedInClient.CreateAsync(factory);
        var userName = await RegisterAsync(client, NewTag(), "شهرزاد البغدادي");

        var page = await SearchAsync(client, "بغداد");

        Assert.Contains(page.Items, user => user.UserName == userName);
    }

    [Fact]
    public async Task Does_not_return_the_current_user()
    {
        using var client = await SignedInClient.CreateAsync(factory);

        Assert.Empty((await SearchAsync(client, client.User.UserName)).Items);
    }

    [Theory]
    [InlineData("%%")]
    [InlineData("\\\\")]
    public async Task Pattern_characters_have_no_special_meaning(string query)
    {
        using var client = await SignedInClient.CreateAsync(factory);
        await RegisterAsync(client, NewTag(), "Someone");

        Assert.Empty((await SearchAsync(client, query)).Items);
    }

    [Fact]
    public async Task Underscore_only_matches_an_underscore()
    {
        using var client = await SignedInClient.CreateAsync(factory);
        var tag = NewTag();
        await RegisterAsync(client, $"{tag}xa", "Someone");
        var expected = await RegisterAsync(client, $"{tag}_a", "Someone");

        var page = await SearchAsync(client, $"{tag}_a");

        Assert.Equal(expected, Assert.Single(page.Items).UserName);
    }

    [Fact]
    public async Task Pages_cover_every_user_once()
    {
        using var client = await SignedInClient.CreateAsync(factory);
        var tag = NewTag();
        string[] expected = [$"{tag}.b", $"{tag}_A", $"{tag}1", $"{tag}z", $"{tag}C"];
        foreach (var name in expected)
        {
            await RegisterAsync(client, name, "Someone");
        }

        var found = new List<string>();
        string? cursor = null;
        do
        {
            var page = await SearchAsync(client, tag, cursor, limit: 2);
            Assert.InRange(page.Items.Count, 1, 2);
            found.AddRange(page.Items.Select(user => user.UserName));
            cursor = page.NextCursor;
        }
        while (cursor is not null);

        Assert.Equal(expected.Order(StringComparer.Ordinal), found.Order(StringComparer.Ordinal));
    }

    [Theory]
    [InlineData("query=a")]
    [InlineData("query=%20%20%20")]
    [InlineData("")]
    [InlineData("query=mona&limit=51")]
    public async Task Invalid_search_is_rejected(string queryString)
    {
        using var client = await SignedInClient.CreateAsync(factory);

        using var response = await client.Http.GetAsync($"/api/users?{queryString}", Token);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    private static string NewTag() => $"t{Guid.NewGuid():N}"[..12];

    private static async Task<string> RegisterAsync(SignedInClient client, string userName, string displayName)
    {
        var request = TestUser.NewRegistration() with { UserName = userName, DisplayName = displayName };
        using var response = await client.Http.PostAsJsonAsync("/api/auth/register", request, Token);
        response.EnsureSuccessStatusCode();
        return userName;
    }

    private static async Task<CursorPage<UserProfileResponse>> SearchAsync(
        SignedInClient client,
        string query,
        string? cursor = null,
        int limit = 20)
    {
        var url = $"/api/users?query={Uri.EscapeDataString(query)}&limit={limit}";
        if (cursor is not null)
        {
            url += $"&cursor={Uri.EscapeDataString(cursor)}";
        }

        return (await client.Http.GetFromJsonAsync<CursorPage<UserProfileResponse>>(url, Token))!;
    }
}
