using Aurevix.Api.Auth;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Shared.Chat.Models;

/// <summary>Tables of the shared private chat.</summary>
internal static class ChatModel
{
    internal static void Configure(ModelBuilder builder)
    {
        builder.Entity<ChatConversation>(entity =>
        {
            entity.HasKey(item => item.Id);
            entity.Property(item => item.Type).HasMaxLength(16).IsRequired();
            entity.Property(item => item.DirectConversationKey).HasMaxLength(64).IsRequired();
            entity.Property(item => item.LastMessageSequence).IsConcurrencyToken();
            entity.HasIndex(item => item.DirectConversationKey).IsUnique();
        });
        builder.Entity<ChatParticipant>(entity =>
        {
            entity.HasKey(item => new { item.ConversationId, item.UserId });
            entity.Property(item => item.UserId).HasMaxLength(450).IsRequired();
            entity.HasIndex(item => new { item.UserId, item.ConversationId });
            entity
                .HasOne(item => item.Conversation)
                .WithMany(conversation => conversation.Participants)
                .HasForeignKey(item => item.ConversationId)
                .OnDelete(DeleteBehavior.Cascade);
            entity
                .HasOne(item => item.User)
                .WithMany()
                .HasForeignKey(item => item.UserId)
                .OnDelete(DeleteBehavior.Restrict);
        });
        builder.Entity<ChatMessage>(entity =>
        {
            entity.HasKey(item => item.Id);
            entity.Property(item => item.SenderUserId).HasMaxLength(450).IsRequired();
            entity.Property(item => item.Body).HasMaxLength(2000).IsRequired();
            entity.HasIndex(item => new { item.ConversationId, item.Sequence }).IsUnique();
            entity
                .HasIndex(item => new
                {
                    item.ConversationId,
                    item.SenderUserId,
                    item.ClientMessageId,
                })
                .IsUnique();
            entity
                .HasOne(item => item.Conversation)
                .WithMany(conversation => conversation.Messages)
                .HasForeignKey(item => item.ConversationId)
                .OnDelete(DeleteBehavior.Cascade);
            entity
                .HasOne(item => item.Sender)
                .WithMany()
                .HasForeignKey(item => item.SenderUserId)
                .OnDelete(DeleteBehavior.Restrict);
        });
    }
}
