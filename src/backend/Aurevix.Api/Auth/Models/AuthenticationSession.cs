namespace Aurevix.Api.Auth;

public sealed class AuthenticationSession
{
    // Persist only the SHA-256 digest, never the JWT or its random sid.
    public string Id { get; set; } = string.Empty;
    public string UserId { get; set; } = string.Empty;
    public string SecurityStampHash { get; set; } = string.Empty;
    public string RolesHash { get; set; } = string.Empty;
    public DateTimeOffset CreatedAtUtc { get; set; }
    public DateTimeOffset ExpiresAtUtc { get; set; }
    public DateTimeOffset? RevokedAtUtc { get; set; }
    public ApplicationUser User { get; set; } = null!;
}
