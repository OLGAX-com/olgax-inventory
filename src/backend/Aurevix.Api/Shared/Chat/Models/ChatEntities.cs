using System.ComponentModel.DataAnnotations;
using Aurevix.Api.Auth;

namespace Aurevix.Api.Shared.Chat.Models;

public sealed class ChatConversation
{
    public Guid Id { get; set; }

    [MaxLength(16)]
    public string Type { get; set; } = "Direct";

    [MaxLength(64)]
    public string DirectConversationKey { get; set; } = string.Empty;

    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? LastMessageAtUtc { get; set; }
    public long LastMessageSequence { get; set; }

    public ICollection<ChatParticipant> Participants { get; set; } = new List<ChatParticipant>();
    public ICollection<ChatMessage> Messages { get; set; } = new List<ChatMessage>();
}

public sealed class ChatParticipant
{
    public Guid ConversationId { get; set; }

    [MaxLength(450)]
    public string UserId { get; set; } = string.Empty;

    public DateTimeOffset JoinedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public long LastReadSequence { get; set; }
    public long ClearedThroughSequence { get; set; }

    public ChatConversation Conversation { get; set; } = null!;
    public ApplicationUser User { get; set; } = null!;
}

public sealed class ChatMessage
{
    public Guid Id { get; set; }
    public Guid ConversationId { get; set; }
    public long Sequence { get; set; }

    [MaxLength(450)]
    public string SenderUserId { get; set; } = string.Empty;

    [MaxLength(2000)]
    public string Body { get; set; } = string.Empty;

    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public Guid ClientMessageId { get; set; }

    public ChatConversation Conversation { get; set; } = null!;
    public ApplicationUser Sender { get; set; } = null!;
}
