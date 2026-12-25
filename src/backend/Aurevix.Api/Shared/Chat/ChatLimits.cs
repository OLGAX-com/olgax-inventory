namespace Aurevix.Api.Shared.Chat;

/// <summary>Limits for private chat. The browser uses the same message length from chat/limits.ts.</summary>
public static class ChatLimits
{
    // Also the column size in the database. A higher value needs a new migration.
    public const int MaximumMessageLength = 2000;
    public const int DefaultMessagePageSize = 50;
    public const int MaximumMessagePageSize = 100;
    public const int MaximumContactPageSize = 50;
}
