using Microsoft.AspNetCore.Identity;

namespace Aurevix.Api.Auth;

public class ApplicationUser : IdentityUser
{
    public bool IsActive { get; set; } = true;
}
