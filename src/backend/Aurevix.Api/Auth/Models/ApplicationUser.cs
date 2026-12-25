using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Identity;

namespace Aurevix.Api.Auth;

public enum AccountSetupState
{
    Complete = 0,
    PasswordRequired = 1,
    EmailRequired = 2,
}

public class ApplicationUser : IdentityUser
{
    public AccountSetupState AccountSetup { get; set; }

    public bool IsActive { get; set; } = true;

    [MaxLength(120)]
    public string? FullName { get; set; }
}
