using Microsoft.AspNetCore.Identity;
using System.ComponentModel.DataAnnotations;

namespace Aurevix.Api.Auth;

public class ApplicationUser : IdentityUser
{
    public bool IsActive { get; set; } = true;

    [MaxLength(120)]
    public string? FullName { get; set; }
}
