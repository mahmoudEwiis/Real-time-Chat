using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using RealTimeChat.Domain.Reports;
using RealTimeChat.Infrastructure.Persistence;
using RealTimeChat.IntegrationTests.Auth;
using RealTimeChat.IntegrationTests.Support;
using static RealTimeChat.IntegrationTests.Conversations.ChatRequests;

namespace RealTimeChat.IntegrationTests.Reports;

public class ReportTests(DatabaseApiFactory factory)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Report_keeps_what_the_message_said()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        var message = await SendAsync(omar, conversation.Id, "Buy now!");

        await ReportAsync(sara, MessageUrl(message.Id), "spam", "  Every day  ");
        using var deleted = await omar.Http.DeleteAsync(
            $"/api/conversations/{conversation.Id}/messages/{message.Id}", Token);
        deleted.EnsureSuccessStatusCode();

        var report = Assert.Single(await ReadAsync(sara));
        Assert.Equal(await GetIdAsync(omar), report.ReportedUserId);
        Assert.Equal(message.Id, report.MessageId);
        Assert.Equal("Buy now!", report.MessageBody);
        Assert.Equal(ReportReason.Spam, report.Reason);
        Assert.Equal("Every day", report.Details);
    }

    [Fact]
    public async Task Reporting_again_replaces_the_first_report()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        var message = await SendAsync(omar, conversation.Id, "Hello");
        var userUrl = UserUrl(await GetIdAsync(omar));

        foreach (var url in new[] { MessageUrl(message.Id), userUrl })
        {
            await ReportAsync(sara, url, "spam", "First");
            await ReportAsync(sara, url, "harassment");
        }

        var reports = await ReadAsync(sara);
        Assert.Equal(2, reports.Count);
        Assert.Single(reports, report => report.MessageId is null && report.MessageBody is null);
        Assert.All(reports, report => Assert.Equal((ReportReason.Harassment, null), (report.Reason, report.Details)));
    }

    [Fact]
    public async Task Simultaneous_reports_are_stored_once()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var url = UserUrl(await GetIdAsync(omar));

        await Task.WhenAll(Enumerable.Range(0, 5).Select(_ => ReportAsync(sara, url, "other")));

        Assert.Single(await ReadAsync(sara));
    }

    [Fact]
    public async Task Only_visible_messages_of_others_can_be_reported()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var mona = await SignedInClient.CreateAsync(factory);
        var group = await CreateGroupAsync(sara, "Trip", omar);
        var message = await SendAsync(sara, group.Id, "Before Mona");
        var deleted = await SendAsync(sara, group.Id, "Wrong group");
        using (await sara.Http.DeleteAsync($"/api/conversations/{group.Id}/messages/{deleted.Id}", Token))
        {
        }

        using var stranger = await TryReportAsync(mona, MessageUrl(message.Id), "spam");
        using var added = await sara.Http.PostAsJsonAsync(
            $"/api/groups/{group.Id}/members",
            new { memberIds = new[] { await GetIdAsync(mona) }, shareHistory = false },
            Token);
        added.EnsureSuccessStatusCode();
        using var hidden = await TryReportAsync(mona, MessageUrl(message.Id), "spam");
        using var gone = await TryReportAsync(omar, MessageUrl(deleted.Id), "spam");
        using var notice = await TryReportAsync(omar, MessageUrl(group.LastMessage!.Id), "spam");
        using var own = await TryReportAsync(sara, MessageUrl(message.Id), "spam");

        foreach (var response in new[] { stranger, hidden, gone, notice })
        {
            await ProblemAssert.HasCodeAsync(response, HttpStatusCode.NotFound, "messages.not_found");
        }

        await ProblemAssert.HasCodeAsync(own, HttpStatusCode.BadRequest, "reports.own");
    }

    [Fact]
    public async Task Only_another_existing_user_can_be_reported()
    {
        using var sara = await SignedInClient.CreateAsync(factory);

        using var self = await TryReportAsync(sara, UserUrl(await GetIdAsync(sara)), "spam");
        using var nobody = await TryReportAsync(sara, UserUrl(Guid.NewGuid()), "spam");

        await ProblemAssert.HasCodeAsync(self, HttpStatusCode.BadRequest, "reports.own");
        await ProblemAssert.HasCodeAsync(nobody, HttpStatusCode.NotFound, "users.not_found");
    }

    [Fact]
    public async Task Blocked_person_can_still_be_reported()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        var message = await SendAsync(omar, conversation.Id, "Hello");
        var omarId = await GetIdAsync(omar);
        using (await sara.Http.PutAsync($"/api/blocks/{omarId}", content: null, Token))
        {
        }

        await ReportAsync(sara, MessageUrl(message.Id), "harassment");
        await ReportAsync(sara, UserUrl(omarId), "harassment");

        Assert.Equal(2, (await ReadAsync(sara)).Count);
    }

    [Fact]
    public async Task Invalid_report_is_rejected()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var url = UserUrl(await GetIdAsync(omar));

        using var noReason = await TryReportAsync(sara, url, null);
        using var unknownReason = await TryReportAsync(sara, url, "boring");
        using var tooLong = await TryReportAsync(sara, url, "spam", new string('a', Report.DetailsMaxLength + 1));

        Assert.Equal(HttpStatusCode.BadRequest, noReason.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, unknownReason.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, tooLong.StatusCode);
    }

    private static string MessageUrl(Guid messageId) => $"/api/reports/messages/{messageId}";

    private static string UserUrl(Guid userId) => $"/api/reports/users/{userId}";

    private static Task<HttpResponseMessage> TryReportAsync(
        SignedInClient client,
        string url,
        string? reason,
        string? details = null) =>
        client.Http.PutAsJsonAsync(url, new { reason, details }, Token);

    private static async Task ReportAsync(SignedInClient client, string url, string reason, string? details = null)
    {
        using var response = await TryReportAsync(client, url, reason, details);
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
    }

    private async Task<List<Report>> ReadAsync(SignedInClient reporter)
    {
        var reporterId = await GetIdAsync(reporter);
        await using var scope = factory.Services.CreateAsyncScope();
        var database = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        return await database.Reports.Where(report => report.ReporterId == reporterId).ToListAsync(Token);
    }
}
