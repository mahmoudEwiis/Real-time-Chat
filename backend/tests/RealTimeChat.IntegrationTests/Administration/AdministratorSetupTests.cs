using System.Net;
using RealTimeChat.IntegrationTests.Auth;

namespace RealTimeChat.IntegrationTests.Administration;

/// <summary>Has a database of its own, because the setting applies to all users.</summary>
public class AdministratorSetupTests
{
    private const string Reports = "/api/administration/reports";

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Setting_is_the_complete_list_of_administrators()
    {
        await using var factory = new DatabaseApiFactory();
        await factory.InitializeAsync();
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);

        Assert.Equal(HttpStatusCode.Forbidden, await OpenReportsAsync(sara));

        await StartAsync(factory, $" {sara.User.UserName.ToUpperInvariant()} , nobody_has_this,");
        await sara.UseTokenAsync(await sara.RefreshAsync());
        await omar.UseTokenAsync(await omar.RefreshAsync());
        Assert.Equal(HttpStatusCode.OK, await OpenReportsAsync(sara));
        Assert.Equal(HttpStatusCode.Forbidden, await OpenReportsAsync(omar));

        await StartAsync(factory, userNames: null);
        Assert.Equal(HttpStatusCode.OK, await OpenReportsAsync(sara));

        await StartAsync(factory, omar.User.UserName);
        Assert.Equal(HttpStatusCode.Unauthorized, await OpenReportsAsync(sara));
        using var saraAgain = await SignedInClient.CreateAsync(factory, sara.User);
        Assert.Equal(HttpStatusCode.Forbidden, await OpenReportsAsync(saraAgain));
        await omar.UseTokenAsync(await omar.RefreshAsync());
        Assert.Equal(HttpStatusCode.OK, await OpenReportsAsync(omar));

        await StartAsync(factory, string.Empty);
        Assert.Equal(HttpStatusCode.Unauthorized, await OpenReportsAsync(omar));
    }

    private static async Task StartAsync(DatabaseApiFactory factory, string? userNames)
    {
        await using var host = factory.WithWebHostBuilder(builder =>
        {
            // A setting without a value would arrive as an empty one.
            if (userNames is not null)
            {
                builder.UseSetting("Administration:UserNames", userNames);
            }
        });
        using var client = host.CreateClient();
        using var response = await client.GetAsync("/health/ready", Token);
        response.EnsureSuccessStatusCode();
    }

    private static async Task<HttpStatusCode> OpenReportsAsync(SignedInClient client)
    {
        using var response = await client.Http.GetAsync(Reports, Token);
        return response.StatusCode;
    }
}
