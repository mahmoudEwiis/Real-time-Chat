using System.Net;
using System.Net.Http.Json;
using RealTimeChat.Application.Conversations;
using RealTimeChat.IntegrationTests.Auth;
using RealTimeChat.IntegrationTests.RealTime;
using static RealTimeChat.IntegrationTests.Conversations.ChatRequests;

namespace RealTimeChat.IntegrationTests.Conversations;

public class ReceiptTests(DatabaseApiFactory factory)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Both_people_see_how_far_the_other_one_is()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        Assert.Equal(new ReceiptResponse(0, 0), conversation.PartnerReceipt);
        await SendAsync(sara, conversation.Id, "One");
        await SendAsync(sara, conversation.Id, "Two");

        var receipt = await AcknowledgeAsync(omar, conversation.Id, new AcknowledgeRequest(2, 1));

        Assert.Equal(new ReceiptResponse(2, 1), receipt);
        var forSara = Assert.Single((await ListAsync(sara)).Items);
        Assert.Equal((new ReceiptResponse(0, 0), receipt), (forSara.Receipt, forSara.PartnerReceipt));
        var forOmar = Assert.Single((await ListAsync(omar)).Items);
        Assert.Equal((receipt, new ReceiptResponse(0, 0)), (forOmar.Receipt, forOmar.PartnerReceipt));
    }

    [Fact]
    public async Task Only_messages_of_others_after_the_last_read_one_are_unread()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        await SendAsync(sara, conversation.Id, "One");
        await SendAsync(sara, conversation.Id, "Two");
        await SendAsync(omar, conversation.Id, "Three");
        await SendAsync(sara, conversation.Id, "Four");
        Assert.Equal((1, 3), (await UnreadAsync(sara), await UnreadAsync(omar)));

        await AcknowledgeAsync(omar, conversation.Id, new AcknowledgeRequest(DeliveredNumber: 4, ReadNumber: 1));
        Assert.Equal((1, 2), (await UnreadAsync(sara), await UnreadAsync(omar)));

        await AcknowledgeAsync(omar, conversation.Id, new AcknowledgeRequest(DeliveredNumber: 4, ReadNumber: 4));
        Assert.Equal((1, 0), (await UnreadAsync(sara), await UnreadAsync(omar)));

        static async Task<int> UnreadAsync(SignedInClient client) =>
            Assert.Single((await ListAsync(client)).Items).UnreadCount;
    }

    [Fact]
    public async Task Members_are_told_once_about_a_change()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        await SendAsync(sara, conversation.Id, "One");
        await using var saraDevice = await LiveConnection.OpenAsync(factory, sara);
        await using var omarDevice = await LiveConnection.OpenAsync(factory, omar);

        await AcknowledgeAsync(omar, conversation.Id, new AcknowledgeRequest(1));
        await AcknowledgeAsync(omar, conversation.Id, new AcknowledgeRequest(1));
        await AcknowledgeAsync(omar, conversation.Id, new AcknowledgeRequest(1, 1));

        var omarId = await GetIdAsync(omar);
        foreach (var device in new[] { saraDevice, omarDevice })
        {
            // The repeated request in between was not announced.
            Assert.Equal(
                new ReceiptChangedEvent(conversation.Id, omarId, new ReceiptResponse(1, 0)),
                await device.NextReceiptAsync());
            Assert.Equal(
                new ReceiptChangedEvent(conversation.Id, omarId, new ReceiptResponse(1, 1)),
                await device.NextReceiptAsync());
        }
    }

    [Fact]
    public async Task Simultaneous_requests_keep_the_highest_numbers()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);
        for (var i = 0; i < 8; i++)
        {
            await SendAsync(sara, conversation.Id, "Hello");
        }

        await Task.WhenAll(Enumerable.Range(1, 8).Select(number =>
            AcknowledgeAsync(omar, conversation.Id, new AcknowledgeRequest(number, 9 - number))));

        Assert.Equal(new ReceiptResponse(8, 8), Assert.Single((await ListAsync(omar)).Items).Receipt);
    }

    [Fact]
    public async Task Strangers_get_not_found()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        using var stranger = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);

        using var response = await TryAcknowledgeAsync(stranger, conversation.Id, new AcknowledgeRequest(1));

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Negative_numbers_are_rejected()
    {
        using var sara = await SignedInClient.CreateAsync(factory);
        using var omar = await SignedInClient.CreateAsync(factory);
        var conversation = await OpenAsync(sara, omar);

        using var response = await TryAcknowledgeAsync(sara, conversation.Id, new AcknowledgeRequest(-1));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    private static Task<HttpResponseMessage> TryAcknowledgeAsync(
        SignedInClient client,
        Guid conversationId,
        AcknowledgeRequest request) =>
        client.Http.PutAsJsonAsync($"/api/conversations/{conversationId}/receipt", request, Token);

    private static async Task<ReceiptResponse> AcknowledgeAsync(
        SignedInClient client,
        Guid conversationId,
        AcknowledgeRequest request)
    {
        using var response = await TryAcknowledgeAsync(client, conversationId, request);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<ReceiptResponse>(Token))!;
    }
}
