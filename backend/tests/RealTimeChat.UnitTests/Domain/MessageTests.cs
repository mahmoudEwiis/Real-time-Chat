using RealTimeChat.Domain.Conversations;

namespace RealTimeChat.UnitTests.Domain;

public class MessageTests
{
    private static readonly DateTimeOffset Now = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);

    private readonly Guid _sara = Guid.NewGuid();
    private readonly Guid _omar = Guid.NewGuid();
    private readonly Conversation _conversation;

    public MessageTests() => _conversation = Conversation.StartDirect(_sara, _omar, Now);

    [Fact]
    public void Message_keeps_what_was_sent()
    {
        var clientId = Guid.NewGuid();

        var message = _conversation.Post(_sara, clientId, "أهلا", Now);

        Assert.Equal(_conversation.Id, message.ConversationId);
        Assert.Equal(_sara, message.SenderId);
        Assert.Equal(clientId, message.ClientId);
        Assert.Equal("أهلا", message.Body);
        Assert.Equal(Now, message.SentAt);
    }

    [Fact]
    public void Messages_are_numbered_in_order_even_when_the_clock_goes_back()
    {
        var first = _conversation.Post(_sara, Guid.NewGuid(), "1", Now);
        var second = _conversation.Post(_omar, Guid.NewGuid(), "2", Now.AddSeconds(-5));

        Assert.Equal([1, 2], [first.Number, second.Number]);
        Assert.Equal(2, _conversation.LastMessageNumber);
    }

    [Fact]
    public void Each_conversation_has_its_own_numbers()
    {
        _conversation.Post(_sara, Guid.NewGuid(), "Hello", Now);
        var other = Conversation.StartDirect(_sara, Guid.NewGuid(), Now);

        Assert.Equal(1, other.Post(_sara, Guid.NewGuid(), "Hello", Now).Number);
    }

    [Fact]
    public void New_message_is_activity_in_the_conversation()
    {
        _conversation.Post(_sara, Guid.NewGuid(), "Hello", Now.AddHours(1));

        Assert.Equal(Now.AddHours(1), _conversation.LastActivityAt);
        Assert.Equal(Now, _conversation.CreatedAt);
    }

    [Theory]
    [InlineData("")]
    [InlineData(" \n ")]
    public void Empty_message_is_rejected_without_using_a_number(string body)
    {
        Assert.Throws<ArgumentException>(() => _conversation.Post(_sara, Guid.NewGuid(), body, Now));

        Assert.Equal(0, _conversation.LastMessageNumber);
    }

    [Fact]
    public void Message_length_is_limited()
    {
        var longest = new string('a', Message.BodyMaxLength);

        Assert.Equal(longest, _conversation.Post(_sara, Guid.NewGuid(), longest, Now).Body);
        Assert.Throws<ArgumentOutOfRangeException>(
            () => _conversation.Post(_sara, Guid.NewGuid(), longest + "a", Now));
    }

    [Fact]
    public void Only_texts_in_the_same_conversation_can_be_answered()
    {
        var question = _conversation.Post(_sara, Guid.NewGuid(), "Where?", Now);
        var elsewhere = Conversation.StartGroup("Friends", _sara, [_omar], Now);
        var notice = elsewhere.Announce(MessageKind.GroupCreated, _sara, [], Now);

        var answer = _conversation.Post(_omar, Guid.NewGuid(), "Here", Now, question);

        Assert.Equal(question.Id, answer.ReplyToId);
        Assert.Throws<ArgumentException>(() => elsewhere.Post(_omar, Guid.NewGuid(), "Here", Now, question));
        Assert.Throws<ArgumentException>(() => elsewhere.Post(_omar, Guid.NewGuid(), "Nice", Now, notice));
    }

    [Fact]
    public void Changes_are_numbered_across_the_conversation()
    {
        var first = _conversation.Post(_sara, Guid.NewGuid(), "1", Now);
        var second = _conversation.Post(_omar, Guid.NewGuid(), "2", Now);

        _conversation.Edit(second, "two", Now.AddMinutes(1));
        _conversation.Edit(first, "one", Now.AddMinutes(2));

        Assert.Equal(("one", 2, Now.AddMinutes(2)), (first.Body, first.ChangeNumber, first.EditedAt));
        Assert.Equal(("two", 1, Now.AddMinutes(1)), (second.Body, second.ChangeNumber, second.EditedAt));
        Assert.Equal((2, 2, Now), (_conversation.LastChangeNumber, _conversation.LastMessageNumber, _conversation.LastActivityAt));
    }

    [Fact]
    public void Only_texts_of_the_conversation_can_be_edited()
    {
        var group = Conversation.StartGroup("Friends", _sara, [_omar], Now);
        var notice = group.Announce(MessageKind.GroupCreated, _sara, [], Now);
        var message = _conversation.Post(_sara, Guid.NewGuid(), "Hello", Now);

        Assert.Throws<InvalidOperationException>(() => group.Edit(notice, "Hi", Now));
        Assert.Throws<ArgumentException>(() => group.Edit(message, "Hi", Now));
        Assert.Throws<ArgumentException>(() => _conversation.Edit(message, " ", Now));
        Assert.Equal((0, 0), (group.LastChangeNumber, _conversation.LastChangeNumber));
    }

    [Fact]
    public void Deleted_message_keeps_only_its_place()
    {
        var question = _conversation.Post(_omar, Guid.NewGuid(), "Where?", Now);
        var message = _conversation.Post(_sara, Guid.NewGuid(), "Here", Now, question);
        _conversation.Edit(message, "There", Now.AddMinutes(1));

        _conversation.Delete(message, Now.AddMinutes(2));

        Assert.Equal((string.Empty, null, null), (message.Body, message.ReplyToId, message.EditedAt));
        Assert.Equal((2, 2, Now.AddMinutes(2)), (message.Number, message.ChangeNumber, message.DeletedAt));
        Assert.Equal((2, Now), (_conversation.LastMessageNumber, _conversation.LastActivityAt));
        Assert.Throws<InvalidOperationException>(() => _conversation.Edit(message, "Back", Now));
        Assert.Throws<InvalidOperationException>(() => _conversation.Delete(message, Now));
        Assert.Throws<ArgumentException>(() => _conversation.Post(_omar, Guid.NewGuid(), "What?", Now, message));
    }

    [Fact]
    public void Only_texts_of_the_conversation_can_be_deleted()
    {
        var group = Conversation.StartGroup("Friends", _sara, [_omar], Now);
        var notice = group.Announce(MessageKind.GroupCreated, _sara, [], Now);
        var message = _conversation.Post(_sara, Guid.NewGuid(), "Hello", Now);

        Assert.Throws<InvalidOperationException>(() => group.Delete(notice, Now));
        Assert.Throws<ArgumentException>(() => group.Delete(message, Now));
        Assert.Equal("Hello", message.Body);
    }

    [Fact]
    public void Everybody_has_up_to_one_reaction()
    {
        var message = _conversation.Post(_sara, Guid.NewGuid(), "Hello", Now);

        _conversation.React(message, _omar, "👍", Now);
        _conversation.React(message, _sara, "😂", Now);
        _conversation.React(message, _omar, "❤️", Now);

        Assert.Equal([(_omar, "❤️"), (_sara, "😂")], message.Reactions.Select(item => (item.UserId, item.Emoji)));
        Assert.Equal((3, 3), (message.ChangeNumber, _conversation.LastChangeNumber));

        _conversation.React(message, _omar, null, Now);
        Assert.Equal(_sara, Assert.Single(message.Reactions).UserId);
        Assert.Null(message.EditedAt);

        _conversation.Delete(message, Now);
        Assert.Empty(message.Reactions);
    }

    [Fact]
    public void Only_texts_that_exist_have_reactions()
    {
        var group = Conversation.StartGroup("Friends", _sara, [_omar], Now);
        var notice = group.Announce(MessageKind.GroupCreated, _sara, [], Now);
        var message = _conversation.Post(_sara, Guid.NewGuid(), "Hello", Now);

        Assert.Throws<InvalidOperationException>(() => group.React(notice, _omar, "👍", Now));
        Assert.Throws<ArgumentException>(() => group.React(message, _omar, "👍", Now));
        Assert.Throws<ArgumentException>(() => _conversation.React(message, _omar, "Hi", Now));

        _conversation.Delete(message, Now);
        Assert.Throws<InvalidOperationException>(() => _conversation.React(message, _omar, "👍", Now));
    }

    [Fact]
    public void Attachments_are_sent_once_and_by_their_uploader()
    {
        var photo = Attachment.CreateImage(_sara, "a.webp", 10, 4, 3, Now);
        var file = Attachment.CreateFile(_sara, "b.pdf", 20, Now);

        var message = _conversation.Post(_sara, Guid.NewGuid(), "", Now, attachments: [file, photo]);

        Assert.Equal([(file.Id, 0), (photo.Id, 1)], message.Attachments.Select(item => (item.Id, item.Position)));
        Assert.All(message.Attachments, item => Assert.Equal(message.Id, item.MessageId));
        Assert.Throws<InvalidOperationException>(
            () => _conversation.Post(_sara, Guid.NewGuid(), "Again", Now, attachments: [file]));
        Assert.Throws<InvalidOperationException>(() => _conversation.Post(
            _omar, Guid.NewGuid(), "Mine", Now, attachments: [Attachment.CreateFile(_sara, "c.pdf", 1, Now)]));

        _conversation.Delete(message, Now);
        Assert.Empty(message.Attachments);
    }

    [Fact]
    public void Message_has_a_limited_number_of_attachments()
    {
        var files = Enumerable.Range(0, Message.MaxAttachments + 1)
            .Select(_ => Attachment.CreateFile(_sara, "a.pdf", 1, Now))
            .ToList();

        Assert.Throws<ArgumentOutOfRangeException>(
            () => _conversation.Post(_sara, Guid.NewGuid(), "Many", Now, attachments: files));
    }
}
