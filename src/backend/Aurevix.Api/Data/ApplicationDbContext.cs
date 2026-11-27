using Aurevix.Api.Auth;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Data;

public class ApplicationDbContext
    : IdentityDbContext<ApplicationUser>
{
    public DbSet<AuthenticationSession> AuthenticationSessions => Set<AuthenticationSession>();

    public ApplicationDbContext(
        DbContextOptions<ApplicationDbContext> options)
        : base(options)
    {
    }

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);
        builder.Entity<ApplicationUser>().Property(user => user.IsActive).HasDefaultValue(true);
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
                nameof(ApplicationUser.UserName), nameof(ApplicationUser.LockoutEnd)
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
