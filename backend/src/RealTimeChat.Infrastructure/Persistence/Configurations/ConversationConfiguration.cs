using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using RealTimeChat.Domain.Conversations;
using RealTimeChat.Infrastructure.Identity;

namespace RealTimeChat.Infrastructure.Persistence.Configurations;

/// <summary>Users who take part in conversations cannot be deleted, because others would lose their history.</summary>
internal sealed class ConversationConfiguration :
    IEntityTypeConfiguration<Conversation>,
    IEntityTypeConfiguration<ConversationMember>,
    IEntityTypeConfiguration<Message>
{
    public const string DirectKeyIndex = "ix_conversations_direct_key";
    public const string ClientIdIndex = "ix_messages_sender_id_client_id";

    // Two ids of 32 digits and a separator.
    private const int DirectKeyLength = 65;

    public void Configure(EntityTypeBuilder<Conversation> builder)
    {
        builder.ToTable("conversations");
        builder.Property(conversation => conversation.Id).ValueGeneratedNever();
        builder.Property(conversation => conversation.DirectKey).HasMaxLength(DirectKeyLength);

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
        builder.Property(message => message.Body).HasMaxLength(Message.BodyMaxLength);

        // Also serves reading the history of a conversation page by page.
        builder.HasIndex(message => new { message.ConversationId, message.Number }).IsUnique();
        builder.HasIndex(message => new { message.SenderId, message.ClientId })
            .HasDatabaseName(ClientIdIndex)
            .IsUnique();

        builder.HasOne<Conversation>().WithMany().HasForeignKey(message => message.ConversationId);
        builder.HasOne<ApplicationUser>()
            .WithMany()
            .HasForeignKey(message => message.SenderId)
            .HasConstraintName("fk_messages_users_sender_id")
            .OnDelete(DeleteBehavior.Restrict);
    }
}
