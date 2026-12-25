using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Auth;

/// <summary>Tables of accounts, sessions, email codes and the audit log.</summary>
internal static class AuthenticationModel
{
    internal static void Configure(ModelBuilder builder)
    {
        builder
            .Entity<ApplicationUser>()
            .Property(user => user.AccountSetup)
            .HasDefaultValue(AccountSetupState.Complete);
        builder.Entity<ApplicationUser>().Property(user => user.IsActive).HasDefaultValue(true);
        builder
            .Entity<ApplicationUser>()
            .HasIndex(user => user.NormalizedEmail)
            .HasDatabaseName("IX_AspNetUsers_NormalizedEmail_Unique")
            .IsUnique()
            .HasFilter("\"NormalizedEmail\" IS NOT NULL AND \"NormalizedEmail\" <> ''");
        builder.Entity<AuditEvent>(entity =>
        {
            entity.Property(item => item.Code).HasMaxLength(40);
            entity.Property(item => item.Category).HasMaxLength(24);
            entity.Property(item => item.Outcome).HasMaxLength(16);
            entity.Property(item => item.ActorUserId).HasMaxLength(128);
            entity.Property(item => item.ActorDisplay).HasMaxLength(80);
            entity.Property(item => item.ActorRoles).HasMaxLength(128);
            entity.Property(item => item.TargetType).HasMaxLength(32);
            entity.Property(item => item.TargetId).HasMaxLength(128);
            entity.Property(item => item.CorrelationId).HasMaxLength(32);
            entity.Property(item => item.ChangedFields).HasMaxLength(256);
            entity.HasIndex(item => new { item.OccurredAtUtc, item.Id });
            entity.HasIndex(item => new
            {
                item.Category,
                item.OccurredAtUtc,
                item.Id,
            });
        });
        builder.Entity<AuthenticationSession>(entity =>
        {
            entity.HasKey(session => session.Id);
            entity.Property(session => session.Id).HasMaxLength(64);
            entity.Property(session => session.SecurityStampHash).HasMaxLength(64).IsRequired();
            entity.Property(session => session.RolesHash).HasMaxLength(64).IsRequired();
            entity.HasIndex(session => new { session.UserId, session.RevokedAtUtc });
            entity.HasIndex(session => session.ExpiresAtUtc);
            entity
                .HasOne(session => session.User)
                .WithMany()
                .HasForeignKey(session => session.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });
        builder.Entity<VerificationChallenge>(entity =>
        {
            entity.HasKey(challenge => challenge.Id);
            entity.Property(challenge => challenge.CodeDigest).HasMaxLength(64).IsRequired();
            entity.Property(challenge => challenge.NormalizedEmail).HasMaxLength(256).IsRequired();
            entity.Property(challenge => challenge.DeliveryStatus).HasMaxLength(16).IsRequired();
            entity.HasIndex(challenge => new
            {
                challenge.UserId,
                challenge.Purpose,
                challenge.CreatedAtUtc,
            });
            entity.HasIndex(challenge => challenge.ExpiresAtUtc);
            entity
                .HasOne(challenge => challenge.User)
                .WithMany()
                .HasForeignKey(challenge => challenge.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });
        builder.Entity<PasswordResetTicket>(entity =>
        {
            entity.HasKey(ticket => ticket.Id);
            entity.Property(ticket => ticket.TicketDigest).HasMaxLength(64).IsRequired();
            entity.Property(ticket => ticket.NormalizedEmail).HasMaxLength(256).IsRequired();
            entity.HasIndex(ticket => ticket.TicketDigest).IsUnique();
            entity.HasIndex(ticket => ticket.ExpiresAtUtc);
            entity
                .HasOne(ticket => ticket.User)
                .WithMany()
                .HasForeignKey(ticket => ticket.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });
    }
}
