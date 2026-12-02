using Aurevix.Api.Auth;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Data;

public class ApplicationDbContext
    : IdentityDbContext<ApplicationUser>
{
    public DbSet<AuthenticationSession> AuthenticationSessions => Set<AuthenticationSession>();
    public DbSet<AuditEvent> AuditEvents => Set<AuditEvent>();
    public DbSet<VerificationChallenge> VerificationChallenges => Set<VerificationChallenge>();
    public DbSet<PasswordResetTicket> PasswordResetTickets => Set<PasswordResetTicket>();

    public ApplicationDbContext(
        DbContextOptions<ApplicationDbContext> options)
        : base(options)
    {
    }

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);
        builder.Entity<ApplicationUser>().Property(user => user.IsActive).HasDefaultValue(true);
        builder.Entity<ApplicationUser>().HasIndex(user => user.NormalizedEmail)
            .HasDatabaseName("IX_AspNetUsers_NormalizedEmail_Unique").IsUnique()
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
            entity.Property(item => item.ChangedFields).HasMaxLength(32);
            entity.HasIndex(item => new { item.OccurredAtUtc, item.Id });
            entity.HasIndex(item => new { item.Category, item.OccurredAtUtc, item.Id });
        });
        builder.Entity<AuthenticationSession>(entity =>
        {
            entity.HasKey(session => session.Id);
            entity.Property(session => session.Id).HasMaxLength(64);
            entity.Property(session => session.SecurityStampHash).HasMaxLength(64).IsRequired();
            entity.Property(session => session.RolesHash).HasMaxLength(64).IsRequired();
            entity.HasIndex(session => new { session.UserId, session.RevokedAtUtc });
            entity.HasIndex(session => session.ExpiresAtUtc);
            entity.HasOne(session => session.User).WithMany().HasForeignKey(session => session.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });
        builder.Entity<VerificationChallenge>(entity =>
        {
            entity.HasKey(challenge => challenge.Id);
            entity.Property(challenge => challenge.CodeDigest).HasMaxLength(64).IsRequired();
            entity.Property(challenge => challenge.NormalizedEmail).HasMaxLength(256).IsRequired();
            entity.Property(challenge => challenge.DeliveryStatus).HasMaxLength(16).IsRequired();
            entity.HasIndex(challenge => new { challenge.UserId, challenge.Purpose, challenge.CreatedAtUtc });
            entity.HasIndex(challenge => challenge.ExpiresAtUtc);
            entity.HasOne(challenge => challenge.User).WithMany().HasForeignKey(challenge => challenge.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });
        builder.Entity<PasswordResetTicket>(entity =>
        {
            entity.HasKey(ticket => ticket.Id);
            entity.Property(ticket => ticket.TicketDigest).HasMaxLength(64).IsRequired();
            entity.Property(ticket => ticket.NormalizedEmail).HasMaxLength(256).IsRequired();
            entity.HasIndex(ticket => ticket.TicketDigest).IsUnique();
            entity.HasIndex(ticket => ticket.ExpiresAtUtc);
            entity.HasOne(ticket => ticket.User).WithMany().HasForeignKey(ticket => ticket.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });
    }

    // Identity writes revoke affected sessions in the same SaveChanges transaction.
    // A remove/re-add or deactivate/reactivate cannot restore an old session.
    private HashSet<string> ChangedUsers()
    {
        ChangeTracker.DetectChanges();
        var ids = ChangeTracker.Entries<ApplicationUser>()
            .Where(entry => entry.State == EntityState.Modified && new[]
            {
                nameof(ApplicationUser.IsActive), nameof(ApplicationUser.SecurityStamp),
                nameof(ApplicationUser.PasswordHash), nameof(ApplicationUser.TwoFactorEnabled),
                nameof(ApplicationUser.UserName), nameof(ApplicationUser.LockoutEnd),
                nameof(ApplicationUser.Email), nameof(ApplicationUser.NormalizedEmail),
                nameof(ApplicationUser.EmailConfirmed)
            }.Any(property => entry.Property(property).IsModified &&
                !Equals(entry.Property(property).OriginalValue, entry.Property(property).CurrentValue)))
            .Select(entry => entry.Entity.Id).ToHashSet();
        ids.UnionWith(ChangeTracker.Entries<IdentityUserRole<string>>()
            .Where(entry => entry.State is EntityState.Added or EntityState.Deleted)
            .Select(entry => entry.Entity.UserId));
        return ids;
    }

    private string[] ChangedRoles() => ChangeTracker.Entries<IdentityRole>()
        .Where(entry => entry.State == EntityState.Deleted ||
            entry.State == EntityState.Modified && entry.Property(role => role.Name).IsModified &&
                entry.Property(role => role.Name).OriginalValue != entry.Entity.Name)
        .Select(entry => entry.Entity.Id).ToArray();

    public override async Task<int> SaveChangesAsync(bool acceptAllChangesOnSuccess, CancellationToken cancellationToken = default)
    {
        var users = ChangedUsers();
        var roles = ChangedRoles();
        if (roles.Length > 0)
            users.UnionWith(await UserRoles.Where(link => roles.Contains(link.RoleId))
                .Select(link => link.UserId).ToListAsync(cancellationToken));
        if (users.Count > 0)
            foreach (var session in await AuthenticationSessions.Where(session => users.Contains(session.UserId) &&
                session.RevokedAtUtc == null).ToListAsync(cancellationToken))
                session.RevokedAtUtc = DateTimeOffset.UtcNow;
        return await base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken);
    }

    public override int SaveChanges(bool acceptAllChangesOnSuccess)
    {
        var users = ChangedUsers();
        var roles = ChangedRoles();
        if (roles.Length > 0)
            users.UnionWith(UserRoles.Where(link => roles.Contains(link.RoleId)).Select(link => link.UserId).ToList());
        if (users.Count > 0)
            foreach (var session in AuthenticationSessions.Where(session => users.Contains(session.UserId) &&
                session.RevokedAtUtc == null).ToList())
                session.RevokedAtUtc = DateTimeOffset.UtcNow;
        return base.SaveChanges(acceptAllChangesOnSuccess);
    }
}
