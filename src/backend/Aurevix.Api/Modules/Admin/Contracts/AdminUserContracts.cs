using System.ComponentModel.DataAnnotations;
using Aurevix.Api.Auth;

namespace Aurevix.Api.Modules.Admin.Users;

public static class AccountStatus
{
    public const string Active = "Active";
    public const string Inactive = "Inactive";

    public static bool IsKnown(string? status) => status is Active or Inactive;
}

public sealed record AdminUserResponse(
    string Id,
    string FullName,
    string Username,
    string WorkEmail,
    string PhoneNumber,
    string Role,
    string AccountStatus,
    bool EmailVerified,
    Guid? LocationId,
    string? LocationName,
    string? LocationType,
    string ConcurrencyStamp,
    bool SetupRequired
);

public sealed class CreateAdminUserRequest
{
    [Required]
    public string FullName { get; set; } = "";

    [Required]
    public string Username { get; set; } = "";

    [Required, EmailAddress, StringLength(254)]
    public string WorkEmail { get; set; } = "";
    public string? PhoneNumber { get; set; }

    [Required]
    public string Role { get; set; } = "";
    public Guid? LocationId { get; set; }

    [Required, StringLength(AccountLimits.MaximumPasswordLength)]
    public string TemporaryPassword { get; set; } = "";

    [Required]
    public string ConfirmTemporaryPassword { get; set; } = "";

    [Required]
    public string AccountStatus { get; set; } = Users.AccountStatus.Active;
}

public sealed class UpdateAdminUserRequest
{
    [Required]
    public string FullName { get; set; } = "";

    [Required, EmailAddress, StringLength(254)]
    public string WorkEmail { get; set; } = "";
    public string? PhoneNumber { get; set; }

    [Required]
    public string Role { get; set; } = "";

    [Required]
    public string AccountStatus { get; set; } = Users.AccountStatus.Active;
    public string? ExpectedConcurrencyStamp { get; set; }
    public Guid? LocationId { get; set; }
}
