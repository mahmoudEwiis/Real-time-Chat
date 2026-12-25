using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using RealTimeChat.Domain.Conversations;
using RealTimeChat.Infrastructure.Persistence;
using RealTimeChat.IntegrationTests.Auth;

namespace RealTimeChat.IntegrationTests.Conversations;

/// <summary>Checks the rules that only the database can enforce when requests run at the same time.</summary>
public class ConversationSchemaTests(DatabaseApiFactory factory)
{
    private static readonly DateTimeOffset Now = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Conversation_is_stored_with_its_members_and_messages()
    {
        var (sara, omar) = await CreateUsersAsync();
        var conversation = Conversation.StartDirect(sara, omar, Now);
        await SaveAsync(conversation, conversation.Post(sara, Guid.NewGuid(), "أهلا 👋", Now.AddMinutes(1)));

        await using var scope = factory.Services.CreateAsyncScope();
        var database = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var stored = await database.Conversations
            .Include(item => item.Members)
            .SingleAsync(item => item.Id == conversation.Id, Token);
        var message = await database.Messages.SingleAsync(item => item.ConversationId == conversation.Id, Token);

        Assert.Equivalent(new[] { sara, omar }, stored.Members.Select(member => member.UserId));
        Assert.Equal(1, stored.LastMessageNumber);
        Assert.Equal(Now.AddMinutes(1), stored.LastActivityAt);
        Assert.Equal("أهلا 👋", message.Body);
    }

    [Fact]
    public async Task Two_people_cannot_have_two_direct_conversations()
    {
        var (sara, omar) = await CreateUsersAsync();
        await SaveAsync(Conversation.StartDirect(sara, omar, Now));

        await AssertViolatesAsync("ix_conversations_direct_key", Conversation.StartDirect(omar, sara, Now));
    }

    [Fact]
    public async Task Two_messages_cannot_have_the_same_number()
    {
        var (sara, omar) = await CreateUsersAsync();
        var conversation = Conversation.StartDirect(sara, omar, Now);
        await SaveAsync(conversation);

        // Two requests that both read the conversation before either of them saved.
        var sameState = await LoadAsync(conversation.Id);
        await SaveAsync(conversation.Post(sara, Guid.NewGuid(), "first", Now));

        await AssertViolatesAsync(
            "ix_messages_conversation_id_number", sameState.Post(omar, Guid.NewGuid(), "second", Now));
    }

    [Fact]
    public async Task Same_message_cannot_be_stored_twice()
    {
        var (sara, omar) = await CreateUsersAsync();
        var conversation = Conversation.StartDirect(sara, omar, Now);
        var clientId = Guid.NewGuid();
        await SaveAsync(conversation, conversation.Post(sara, clientId, "Hello", Now));

        // Another sender may happen to use the same id.
        await SaveAsync(conversation.Post(omar, clientId, "Hello", Now));

        await AssertViolatesAsync("ix_messages_sender_id_client_id", conversation.Post(sara, clientId, "Hello", Now));
    }

    private async Task<(Guid Sara, Guid Omar)> CreateUsersAsync()
    {
        using var client = factory.CreateClient();
        var sara = (await TestUser.RegisterAsync(client)).UserName;
        var omar = (await TestUser.RegisterAsync(client)).UserName;

        await using var scope = factory.Services.CreateAsyncScope();
        var ids = await scope.ServiceProvider.GetRequiredService<ApplicationDbContext>().Users
            .Where(user => user.UserName == sara || user.UserName == omar)
            .Select(user => user.Id)
            .ToListAsync(Token);
        return (ids[0], ids[1]);
    }

    private async Task<Conversation> LoadAsync(Guid id)
    {
        await using var scope = factory.Services.CreateAsyncScope();
        return await scope.ServiceProvider.GetRequiredService<ApplicationDbContext>().Conversations
            .AsNoTracking()
            .SingleAsync(conversation => conversation.Id == id, Token);
    }

    private async Task SaveAsync(params object[] entities)
    {
        await using var scope = factory.Services.CreateAsyncScope();
        var database = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        database.AddRange(entities);
        await database.SaveChangesAsync(Token);
    }

    private async Task AssertViolatesAsync(string index, object entity)
    {
        var exception = await Assert.ThrowsAsync<DbUpdateException>(() => SaveAsync(entity));

        var violation = Assert.IsType<PostgresException>(exception.InnerException);
        Assert.Equal(PostgresErrorCodes.UniqueViolation, violation.SqlState);
        Assert.Equal(index, violation.ConstraintName);
    }
}
