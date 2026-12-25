using System.Net.Http.Json;
using RealTimeChat.Application.Common;
using RealTimeChat.Application.Conversations;
using RealTimeChat.Application.Users;
using RealTimeChat.IntegrationTests.Auth;

namespace RealTimeChat.IntegrationTests.Conversations;

/// <summary>The requests that the chat tests have in common.</summary>
internal static class ChatRequests
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public static string DirectUrl(Guid userId) => $"/api/conversations/direct/{userId}";

    public static async Task<Guid> GetIdAsync(SignedInClient client) =>
        (await client.Http.GetFromJsonAsync<UserResponse>("/api/users/me", Token))!.Id;

    public static async Task<ConversationResponse> OpenAsync(SignedInClient client, SignedInClient other) =>
        await OpenAsync(client, await GetIdAsync(other));

    public static async Task<ConversationResponse> OpenAsync(SignedInClient client, Guid userId)
    {
        using var response = await client.Http.PutAsync(DirectUrl(userId), content: null, Token);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<ConversationResponse>(Token))!;
    }

    public static async Task<CursorPage<ConversationResponse>> ListAsync(
        SignedInClient client,
        string? cursor = null,
        int limit = 30)
    {
        var url = $"/api/conversations?limit={limit}" + (cursor is null ? "" : $"&cursor={cursor}");
        return (await client.Http.GetFromJsonAsync<CursorPage<ConversationResponse>>(url, Token))!;
    }

    public static async Task<ConversationResponse> CreateGroupAsync(
        SignedInClient client,
        string name,
        params SignedInClient[] others)
    {
        var ids = await Task.WhenAll(others.Select(GetIdAsync));
        using var response = await client.Http.PostAsJsonAsync("/api/groups", new CreateGroupRequest(name, ids), Token);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<ConversationResponse>(Token))!;
    }

    public static Task<HttpResponseMessage> TryChangeRoleAsync(
        SignedInClient client,
        Guid groupId,
        Guid memberId,
        object? role) =>
        client.Http.PutAsJsonAsync($"/api/groups/{groupId}/members/{memberId}/role", new { role }, Token);

    public static async Task<IReadOnlyList<GroupMemberResponse>> ListMembersAsync(SignedInClient client, Guid groupId) =>
        (await client.Http.GetFromJsonAsync<IReadOnlyList<GroupMemberResponse>>($"/api/groups/{groupId}/members", Token))!;

    public static Task<HttpResponseMessage> TrySendAsync(
        SignedInClient client,
        Guid conversationId,
        string body,
        Guid? clientId = null,
        Guid? replyToId = null) =>
        client.Http.PutAsJsonAsync(
            $"/api/conversations/{conversationId}/messages/{clientId ?? Guid.NewGuid()}",
            new SendMessageRequest(body, replyToId),
            Token);

    public static async Task<MessageResponse> SendAsync(
        SignedInClient client,
        Guid conversationId,
        string body,
        Guid? clientId = null,
        Guid? replyToId = null)
    {
        using var response = await TrySendAsync(client, conversationId, body, clientId, replyToId);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<MessageResponse>(Token))!;
    }
}
