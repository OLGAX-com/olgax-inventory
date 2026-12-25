using Aurevix.Api.Auth;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Purchasing.Preferences;

/// <summary>Table of the saved Purchasing settings.</summary>
internal static class PurchasingPreferenceModel
{
    internal static void Configure(ModelBuilder builder)
    {
        builder.Entity<PurchasingUserPreference>(entity =>
        {
            entity.HasKey(item => item.Id);
            entity.Property(item => item.UserId).HasMaxLength(450).IsRequired();
            entity.Property(item => item.DefaultScreen).HasMaxLength(3).IsRequired();
            entity.Property(item => item.DisplayDensity).HasMaxLength(16).IsRequired();
            entity.Property(item => item.DefaultSearchText).HasMaxLength(128).IsRequired();
            entity.Property(item => item.Revision).IsConcurrencyToken();
            entity.HasIndex(item => item.UserId).IsUnique();
            entity
                .HasOne<ApplicationUser>()
                .WithMany()
                .HasForeignKey(item => item.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });
    }
}
