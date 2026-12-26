using System.Net;
using System.Net.Http.Json;
using RealTimeChat.Application.Administration;
using RealTimeChat.Application.Common;
using RealTimeChat.Domain.Reports;
using RealTimeChat.IntegrationTests.Auth;
using RealTimeChat.IntegrationTests.Support;
using static RealTimeChat.IntegrationTests.Conversations.ChatRequests;

namespace RealTimeChat.IntegrationTests.Administration;

public class ReportAdministrationTests(DatabaseApiFactory factory)
{
    private const string Reports = "/api/administration/reports";

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Report_shows_what_an_administrator_needs()
    {
        using var admin = await Administrators.CreateAsync(factory);
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        var message = await SendAsync(omar, conversation.Id, "Buy now!");
        await ReportAsync(sara, $"messages/{message.Id}", "spam", "Every day");
        await ReportAsync(sara, $"users/{omar.UserId}", "impersonation");

        var reports = await FindAsync(admin, "open", omar);

        Assert.Equal(2, reports.Count);
        var (aboutUser, aboutMessage) = (reports[0], reports[1]);
        Assert.Null(aboutUser.Message);
        Assert.Equal(ReportReason.Impersonation, aboutUser.Reason);
        Assert.Equal(new ReportedMessageResponse(message.Id, "Buy now!"), aboutMessage.Message);
        Assert.Equal((ReportReason.Spam, "Every day"), (aboutMessage.Reason, aboutMessage.Details));
        Assert.Equal(sara.User.UserName, aboutMessage.Reporter.UserName);
        Assert.Equal(omar.User.UserName, aboutMessage.ReportedUser.Profile.UserName);
        Assert.Equal((null, 2), (aboutMessage.ReportedUser.SuspendedAt, aboutMessage.ReportedUser.OpenReports));
        Assert.Null(aboutMessage.Resolution);
    }

    [Fact]
    public async Task Resolved_report_opens_again_when_it_is_repeated()
    {
        using var admin = await Administrators.CreateAsync(factory);
        using var other = await Administrators.CreateAsync(factory);
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        await ReportAsync(sara, $"users/{omar.UserId}", "harassment");
        var url = $"{Reports}/{Assert.Single(await FindAsync(admin, "open", omar)).Id}/resolution";

        await SucceedAsync(admin.Http.PutAsync(url, content: null, Token));
        await SucceedAsync(other.Http.PutAsync(url, content: null, Token));

        Assert.Empty(await FindAsync(admin, "open", omar));
        var resolved = Assert.Single(await FindAsync(admin, "resolved", omar));
        Assert.Equal(admin.User.UserName, resolved.Resolution!.ResolvedBy);
        Assert.Equal(0, resolved.ReportedUser.OpenReports);

        await SucceedAsync(admin.Http.DeleteAsync(url, Token));
        Assert.Single(await FindAsync(admin, "open", omar));

        await SucceedAsync(admin.Http.PutAsync(url, content: null, Token));
        await ReportAsync(sara, $"users/{omar.UserId}", "harassment", "Again");
        Assert.Equal("Again", Assert.Single(await FindAsync(admin, "open", omar)).Details);
        Assert.Empty(await FindAsync(admin, "resolved", omar));
    }

    [Fact]
    public async Task Pages_contain_every_report_once_and_the_latest_first()
    {
        using var admin = await Administrators.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        for (var i = 0; i < 3; i++)
        {
            using var reporter = await SignedInClient.CreateAsync(factory);
            await ReportAsync(reporter, $"users/{omar.UserId}", "other", $"{i}");
        }

        // Other tests report at the same time, so only these are compared.
        var reports = await FindAsync(admin, "open", omar, limit: 1);

        Assert.Equal(["2", "1", "0"], reports.Select(report => report.Details));
    }

    [Fact]
    public async Task Everybody_else_is_kept_out()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var anonymous = factory.CreateClient();
        var id = Guid.NewGuid();

        foreach (var (method, path) in new[]
        {
            (HttpMethod.Get, "reports"),
            (HttpMethod.Put, $"reports/{id}/resolution"),
            (HttpMethod.Delete, $"reports/{id}/resolution"),
            (HttpMethod.Put, $"users/{id}/suspension"),
            (HttpMethod.Delete, $"users/{id}/suspension"),
        })
        {
            using var request = new HttpRequestMessage(method, $"/api/administration/{path}");
            using var visitorRequest = new HttpRequestMessage(method, $"/api/administration/{path}");
            using var response = await sara.Http.SendAsync(request, Token);
            using var visitorResponse = await anonymous.SendAsync(visitorRequest, Token);

            Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
            Assert.Equal(HttpStatusCode.Unauthorized, visitorResponse.StatusCode);
        }
    }

    [Fact]
    public async Task Invalid_requests_are_rejected()
    {
        using var admin = await Administrators.CreateAsync(factory);
        var unknown = $"{Reports}/{Guid.NewGuid()}/resolution";

        foreach (var query in new[] { "status=closed", "status=7", "cursor=x", "limit=0", "limit=51" })
        {
            using var response = await admin.Http.GetAsync($"{Reports}?{query}", Token);
            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        }

        using var resolved = await admin.Http.PutAsync(unknown, content: null, Token);
        using var reopened = await admin.Http.DeleteAsync(unknown, Token);
        await ProblemAssert.HasCodeAsync(resolved, HttpStatusCode.NotFound, "administration.report_not_found");
        await ProblemAssert.HasCodeAsync(reopened, HttpStatusCode.NotFound, "administration.report_not_found");
    }

    private static async Task ReportAsync(SignedInClient client, string path, string reason, string? details = null) =>
        await SucceedAsync(client.Http.PutAsJsonAsync($"/api/reports/{path}", new { reason, details }, Token));

    private static async Task SucceedAsync(Task<HttpResponseMessage> request)
    {
        using var response = await request;
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
    }

    /// <summary>Reads all pages, and returns the reports about one person.</summary>
    private static async Task<List<ReportResponse>> FindAsync(
        SignedInClient admin,
        string status,
        SignedInClient reported,
        int limit = 50)
    {
        var found = new List<ReportResponse>();
        string? cursor = null;
        do
        {
            var page = await admin.Http.GetFromJsonAsync<CursorPage<ReportResponse>>(
                $"{Reports}?status={status}&limit={limit}&cursor={cursor}", Token);
            found.AddRange(page!.Items.Where(report => report.ReportedUser.Profile.Id == reported.UserId));
            cursor = page.NextCursor;
        }
        while (cursor is not null);

        return found;
    }
}
