using System.Security.Cryptography;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;

namespace Aurevix.Api.Auth;

// Reduce the obvious fast path for unknown accounts, without claiming constant time.
public sealed class LoginFailureWork
{
    private readonly PasswordHasher<ApplicationUser> hasher;
    private readonly ApplicationUser placeholder = new();
    private readonly string hash;

    public LoginFailureWork(IOptions<PasswordHasherOptions> options)
    {
        hasher = new PasswordHasher<ApplicationUser>(options);
        hash = hasher.HashPassword(placeholder, Convert.ToHexString(RandomNumberGenerator.GetBytes(32)));
    }

    public void Verify(string password) => hasher.VerifyHashedPassword(placeholder, hash, password);
}
