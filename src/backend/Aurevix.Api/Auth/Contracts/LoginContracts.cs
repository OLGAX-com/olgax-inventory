using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace Aurevix.Api.Auth;

public sealed class LoginRequest
{
    [Required, StringLength(256)]
    public string Username { get; set; } = string.Empty;

    [Required, StringLength(AccountLimits.MaximumPasswordLength)]
    public string Password { get; set; } = string.Empty;
}

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed class ChangePasswordRequest
{
    [Required, StringLength(AccountLimits.MaximumPasswordLength)]
    public string CurrentPassword { get; set; } = string.Empty;

    [Required, StringLength(AccountLimits.MaximumPasswordLength)]
    public string NewPassword { get; set; } = string.Empty;
}
