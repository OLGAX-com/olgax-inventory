using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Shared.Email;

/// <summary>Table of the emails that wait to be sent.</summary>
internal static class EmailOutboxModel
{
    internal static void Configure(ModelBuilder builder)
    {
        builder.Entity<EmailOutboxMessage>(entity =>
        {
            entity.HasKey(item => item.Id);
            entity.Property(item => item.RecipientUserId).HasMaxLength(450).IsRequired();
            entity.Property(item => item.RecipientRole).HasConversion<string>().HasMaxLength(32).IsRequired();
            entity.Property(item => item.Preference).HasConversion<string>().HasMaxLength(32).IsRequired();
            entity.Property(item => item.EventType).HasConversion<string>().HasMaxLength(40).IsRequired();
            entity.Property(item => item.Reference).HasMaxLength(80).IsRequired();
            entity.Property(item => item.Status).HasMaxLength(48).IsRequired();
            entity.Property(item => item.DeliveryStatus).HasConversion<string>().HasMaxLength(16).IsRequired();
            entity.Property(item => item.LastFailureCode).HasMaxLength(40);
            entity.Property(item => item.Version).IsConcurrencyToken();
            entity.HasIndex(item => new { item.SupplierEventId, item.RecipientUserId }).IsUnique();
            entity.HasIndex(item => new { item.DeliveryStatus, item.NextAttemptAtUtc });
        });
    }
}
