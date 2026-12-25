using Aurevix.Api.Auth;
using Aurevix.Api.Modules.Admin.MasterData;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Admin.Access;

/// <summary>Tables of user locations and role permission settings.</summary>
internal static class AdminAccessModel
{
    internal static void Configure(ModelBuilder builder)
    {
        builder.Entity<UserLocationAssignment>(entity =>
        {
            entity.HasKey(item => item.UserId);
            entity.Property(item => item.UserId).HasMaxLength(450);
            entity.HasIndex(item => item.LocationId);
            entity
                .HasOne<ApplicationUser>()
                .WithMany()
                .HasForeignKey(item => item.UserId)
                .OnDelete(DeleteBehavior.Cascade);
            entity
                .HasOne<Location>()
                .WithMany()
                .HasForeignKey(item => item.LocationId)
                .OnDelete(DeleteBehavior.Restrict);
        });
        builder.Entity<RolePermissionSetting>(entity =>
        {
            entity.HasKey(item => new { item.RoleId, item.PermissionKey });
            entity.Property(item => item.RoleId).HasMaxLength(450);
            entity.Property(item => item.PermissionKey).HasMaxLength(40);
            entity.Property(item => item.Level).HasMaxLength(24);
            entity.Property(item => item.Revision).IsConcurrencyToken();
            entity
                .HasOne<IdentityRole>()
                .WithMany()
                .HasForeignKey(item => item.RoleId)
                .OnDelete(DeleteBehavior.Cascade);
        });
    }
}
