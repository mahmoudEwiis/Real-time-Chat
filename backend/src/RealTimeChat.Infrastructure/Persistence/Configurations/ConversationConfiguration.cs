using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using RealTimeChat.Domain.Conversations;
using RealTimeChat.Infrastructure.Identity;

namespace RealTimeChat.Infrastructure.Persistence.Configurations;

/// <summary>Users who take part in conversations cannot be deleted, because others would lose their history.</summary>
internal sealed class ConversationConfiguration :
    IEntityTypeConfiguration<Conversation>,
    IEntityTypeConfiguration<ConversationMember>,
    IEntityTypeConfiguration<Message>,
    IEntityTypeConfiguration<MessageReaction>,
    IEntityTypeConfiguration<Attachment>
{
    public const string DirectKeyIndex = "ix_conversations_direct_key";

    /// <summary>The text of a message in the form that is searched. The database keeps it up to date.</summary>
    public const string SearchTextProperty = "SearchText";

    public const string ClientIdIndex = "ix_messages_sender_id_client_id";

    private const int RoleMaxLength = 20;
    private const int KindMaxLength = 20;

    // Two ids of 32 digits and a separator.
    private const int DirectKeyLength = 65;

    public void Configure(EntityTypeBuilder<Conversation> builder)
    {
        builder.ToTable("conversations", table => table.HasCheckConstraint(
            "ck_conversations_direct_or_group", "(direct_key IS NULL) <> (name IS NULL)"));
        builder.Property(conversation => conversation.Id).ValueGeneratedNever();
        builder.Property(conversation => conversation.DirectKey).HasMaxLength(DirectKeyLength);
        builder.Property(conversation => conversation.Name).HasMaxLength(Conversation.GroupNameMaxLength);

        // Two people who start a conversation at the same moment must end up in the same one.
        builder.HasIndex(conversation => conversation.DirectKey).HasDatabaseName(DirectKeyIndex).IsUnique();

        builder.HasMany(conversation => conversation.Members)
            .WithOne()
            .HasForeignKey(member => member.ConversationId);
    }

    public void Configure(EntityTypeBuilder<ConversationMember> builder)
    {
        builder.ToTable("conversation_members");
        builder.HasKey(member => new { member.ConversationId, member.UserId });
        builder.Property(member => member.Role).HasConversion<string>().HasMaxLength(RoleMaxLength);

        builder.HasOne<ApplicationUser>()
            .WithMany()
            .HasForeignKey(member => member.UserId)
            .HasConstraintName("fk_conversation_members_users_user_id")
            .OnDelete(DeleteBehavior.Restrict);
    }

    public void Configure(EntityTypeBuilder<Message> builder)
    {
        builder.ToTable("messages");
        builder.Property(message => message.Id).ValueGeneratedNever();
        builder.Property(message => message.Kind).HasConversion<string>().HasMaxLength(KindMaxLength);
        builder.Property(message => message.Body).HasMaxLength(Message.BodyMaxLength);

        builder.Property<string>(SearchTextProperty)
            .HasComputedColumnSql($"{SearchText.FunctionName}(body)", stored: true);
        builder.HasIndex(SearchTextProperty).HasMethod("gin").HasOperators("gin_trgm_ops");

        // Also serves reading the history of a conversation page by page.
        builder.HasIndex(message => new { message.ConversationId, message.Number }).IsUnique();
        // Few messages change, so only those are in the index.
        builder.HasIndex(message => new { message.ConversationId, message.ChangeNumber })
            .HasFilter("change_number > 0")
            .IsUnique();
        builder.HasIndex(message => new { message.SenderId, message.ClientId })
            .HasDatabaseName(ClientIdIndex)
            .IsUnique();

        builder.HasOne<Conversation>().WithMany().HasForeignKey(message => message.ConversationId);
        builder.HasOne<Message>()
            .WithMany()
            .HasForeignKey(message => message.ReplyToId)
            .OnDelete(DeleteBehavior.NoAction);
        builder.HasOne<ApplicationUser>()
            .WithMany()
            .HasForeignKey(message => message.SenderId)
            .HasConstraintName("fk_messages_users_sender_id")
            .OnDelete(DeleteBehavior.Restrict);
    }

    public void Configure(EntityTypeBuilder<MessageReaction> builder)
    {
        builder.ToTable("message_reactions");
        builder.HasKey(reaction => new { reaction.MessageId, reaction.UserId });
        builder.Property(reaction => reaction.Emoji).HasMaxLength(MessageReaction.EmojiMaxLength);

        builder.HasOne<Message>()
            .WithMany(message => message.Reactions)
            .HasForeignKey(reaction => reaction.MessageId);
        builder.HasOne<ApplicationUser>()
            .WithMany()
            .HasForeignKey(reaction => reaction.UserId)
            .HasConstraintName("fk_message_reactions_users_user_id")
            .OnDelete(DeleteBehavior.Restrict);
    }

    public void Configure(EntityTypeBuilder<Attachment> builder)
    {
        builder.ToTable("attachments");
        builder.Property(attachment => attachment.Id).ValueGeneratedNever();
        builder.Property(attachment => attachment.Kind).HasConversion<string>().HasMaxLength(KindMaxLength);
        builder.Property(attachment => attachment.FileName).HasMaxLength(Attachment.FileNameMaxLength);

        // Finds the few that nobody has sent.
        builder.HasIndex(attachment => attachment.UploadedAt).HasFilter("message_id IS NULL");

        builder.HasOne<Message>()
            .WithMany(message => message.Attachments)
            .HasForeignKey(attachment => attachment.MessageId);
        builder.HasOne<ApplicationUser>()
            .WithMany()
            .HasForeignKey(attachment => attachment.UploaderId)
            .HasConstraintName("fk_attachments_users_uploader_id")
            .OnDelete(DeleteBehavior.Restrict);
    }
}
