using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using RealTimeChat.Domain.Conversations;
using RealTimeChat.Domain.Reports;
using RealTimeChat.Infrastructure.Identity;

namespace RealTimeChat.Infrastructure.Persistence.Configurations;

internal sealed class ReportConfiguration : IEntityTypeConfiguration<Report>
{
    private const int ReasonMaxLength = 20;

    public void Configure(EntityTypeBuilder<Report> builder)
    {
        builder.ToTable("reports");
        builder.Property(report => report.Id).ValueGeneratedNever();
        builder.Property(report => report.Reason).HasConversion<string>().HasMaxLength(ReasonMaxLength);
        builder.Property(report => report.Details).HasMaxLength(Report.DetailsMaxLength);
        builder.Property(report => report.MessageBody).HasMaxLength(Message.BodyMaxLength);

        // One person cannot make something look worse by reporting it many times.
        builder.HasIndex(report => new { report.ReporterId, report.MessageId })
            .HasFilter("message_id IS NOT NULL")
            .IsUnique();
        builder.HasIndex(report => new { report.ReporterId, report.ReportedUserId })
            .HasFilter("message_id IS NULL")
            .IsUnique();

        // The lists of open and of resolved reports.
        builder.HasIndex(report => new { report.ReportedAt, report.Id })
            .HasDatabaseName("ix_reports_open")
            .HasFilter("resolved_at IS NULL");
        builder.HasIndex(report => new { report.ReportedAt, report.Id }, "Resolved")
            .HasDatabaseName("ix_reports_resolved")
            .HasFilter("resolved_at IS NOT NULL");

        // There is no foreign key to the message, because a group takes its messages with it.
        builder.HasOne<ApplicationUser>()
            .WithMany()
            .HasForeignKey(report => report.ReporterId)
            .HasConstraintName("fk_reports_users_reporter_id")
            .OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<ApplicationUser>()
            .WithMany()
            .HasForeignKey(report => report.ReportedUserId)
            .HasConstraintName("fk_reports_users_reported_user_id")
            .OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<ApplicationUser>()
            .WithMany()
            .HasForeignKey(report => report.ResolvedById)
            .HasConstraintName("fk_reports_users_resolved_by_id")
            .OnDelete(DeleteBehavior.Restrict);
    }
}
