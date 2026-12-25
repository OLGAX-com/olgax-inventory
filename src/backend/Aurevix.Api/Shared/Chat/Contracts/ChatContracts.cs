using System.ComponentModel.DataAnnotations;

namespace Aurevix.Api.Shared.Chat.Contracts;

public sealed record SharedChatContactDto(
    string Id,
    string Username,
    string DisplayName,
    string Role,
    bool SetupPending = false
);

public sealed record SharedChatContactPageDto(
    IReadOnlyList<SharedChatContactDto> Items,
    int Page,
    int PageSize,
    int TotalCount,
    bool HasMore
);

public sealed record SharedChatMessageDto(
    Guid Id,
    long Sequence,
    bool IsMine,
    string Body,
    DateTimeOffset CreatedAtUtc,
    Guid ClientMessageId
);

public sealed record SharedChatConversationDto(
    Guid Id,
    string ContactId,
    string Username,
    string DisplayName,
    string Role,
    int UnreadCount,
    long LastMessageSequence,
    string? LastMessagePreview,
    DateTimeOffset? LastMessageAtUtc,
    bool SetupPending = false,
    bool ContactActive = true,
    long ClearedThroughSequence = 0
);

public sealed record SharedChatMessagePageDto(
    IReadOnlyList<SharedChatMessageDto> Messages,
    bool HasMore,
    long? NextBeforeSequence,
    long ClearedThroughSequence = 0
);

public sealed class SharedChatStartDirectConversationInput
{
    [Required, StringLength(450)]
    public string ContactId { get; init; } = string.Empty;
}

public sealed class SharedChatSendMessageInput
{
    [Required]
    public Guid ClientMessageId { get; init; }

    [Required, StringLength(ChatLimits.MaximumMessageLength, MinimumLength = 1)]
    public string Body { get; init; } = string.Empty;
}

public sealed class SharedChatMarkReadInput
{
    [Range(0, long.MaxValue)]
    public long ThroughSequence { get; init; }
}

public sealed record SharedChatClearResult(long ClearedThroughSequence);

public static class ChatRateLimitPolicy
{
    public const string Api = "chat-api";
    public const string ContactSearch = "chat-contact-search";
}
