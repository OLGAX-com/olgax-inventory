using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Aurevix.Api.Data;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;

namespace Aurevix.Api.Auth;

public sealed record AuthenticatedUser(string Id, string Username, IReadOnlyList<string> Roles);

public sealed record LoginResponse(
    string Message,
    string AccessToken,
    DateTime ExpiresAtUtc,
    AuthenticatedUser User,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? SetupStep = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? MaskedEmail = null
);

[AttributeUsage(AttributeTargets.Method | AttributeTargets.Class)]
public sealed class AllowSetupAttribute : Attribute;

public sealed class AuthenticationSessionService(
    ApplicationDbContext database,
    UserManager<ApplicationUser> users,
    JwtSettings settings,
    TimeProvider clock,
    AuditEventWriter audit
)
{
    public AuthenticatedUser? CurrentUser { get; private set; }

    public static string Hash(string value) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(value)));

    public static string HashRoles(IEnumerable<string> roles) =>
        Hash(JsonSerializer.Serialize(roles.OrderBy(role => role, StringComparer.Ordinal).ToArray()));

    private static string? Step(ApplicationUser user) =>
        user.AccountSetup switch
        {
            AccountSetupState.Complete => null,
            AccountSetupState.PasswordRequired => "password",
            AccountSetupState.EmailRequired => "email",
            _ => throw new InvalidOperationException("Unknown account setup state."),
        };

    public async Task<LoginResponse?> CreateAsync(
        ApplicationUser user,
        IList<string> roles,
        CancellationToken cancellationToken
    )
    {
        var step = Step(user);
        var now = clock.GetUtcNow();
        var expires = now.AddMinutes(30); // Preserve the existing lifetime.
        var sid = Base64UrlEncoder.Encode(RandomNumberGenerator.GetBytes(32));
        var actor = new AuthenticatedUser(user.Id, user.UserName!, step is null ? roles.ToArray() : []);
        await using var transaction = await database.Database.BeginTransactionAsync(cancellationToken);
        database.AuthenticationSessions.Add(
            new AuthenticationSession
            {
                Id = Hash(sid),
                UserId = user.Id,
                SecurityStampHash = Hash(user.SecurityStamp!),
                RolesHash = HashRoles(roles),
                CreatedAtUtc = now,
                ExpiresAtUtc = expires,
            }
        );
        if (!await audit.CommitAsync(transaction, audit.Create(AuditCode.LoginSucceeded, actor), cancellationToken))
            return null;
        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, user.Id),
            new(ClaimTypes.Name, user.UserName!),
            new(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString()),
            new("sid", sid),
        };
        if (step is not null)
            claims.Add(new Claim("setup", step));
        else
            claims.AddRange(roles.Select(role => new Claim(ClaimTypes.Role, role)));
        var token = new JwtSecurityToken(
            settings.Issuer,
            settings.Audience,
            claims,
            notBefore: now.UtcDateTime,
            expires: expires.UtcDateTime,
            signingCredentials: new SigningCredentials(
                new SymmetricSecurityKey(Encoding.UTF8.GetBytes(settings.Key)),
                SecurityAlgorithms.HmacSha256
            )
        );
        return new LoginResponse(
            "Login successful",
            new JwtSecurityTokenHandler().WriteToken(token),
            expires.UtcDateTime,
            actor,
            step,
            step == "email"
            && user.Email is { } email
            && new System.ComponentModel.DataAnnotations.EmailAddressAttribute().IsValid(email)
                ? email[..1] + "***" + email[email.IndexOf('@')..]
                : null
        );
    }

    public async Task<bool> ValidateAsync(
        ClaimsPrincipal principal,
        CancellationToken cancellationToken,
        bool allowSetup = false
    )
    {
        var sid = principal.FindFirstValue("sid");
        var userId = principal.FindFirstValue(ClaimTypes.NameIdentifier);
        if (sid is null || sid.Length != 43 || string.IsNullOrEmpty(userId))
            return false;
        var session = await database.AuthenticationSessions.SingleOrDefaultAsync(
            item => item.Id == Hash(sid),
            cancellationToken
        );
        if (session is null || session.UserId != userId || session.RevokedAtUtc is not null)
            return false;

        var user = await users.FindByIdAsync(userId);
        var roles = user is null ? [] : (await users.GetRolesAsync(user)).ToArray();
        var valid =
            session.ExpiresAtUtc > clock.GetUtcNow()
            && user is not null
            && user.IsActive
            && !user.TwoFactorEnabled
            && !await users.IsLockedOutAsync(user)
            && roles.Length > 0
            && !string.IsNullOrEmpty(user.SecurityStamp)
            && session.SecurityStampHash == Hash(user.SecurityStamp)
            && session.RolesHash == HashRoles(roles);
        if (!valid)
        {
            session.RevokedAtUtc = clock.GetUtcNow();
            await database.SaveChangesAsync(cancellationToken);
            return false;
        }
        // The token cannot promote itself when the database state changes.
        var step = Step(user!);
        if (principal.FindFirstValue("setup") != step || (step is not null && !allowSetup))
            return false;
        if (step is not null)
            roles = [];
        var identity = (ClaimsIdentity)principal.Identity!;
        foreach (var claim in identity.FindAll(ClaimTypes.Role).Concat(identity.FindAll(ClaimTypes.Name)).ToArray())
            identity.RemoveClaim(claim);
        identity.AddClaim(new Claim(ClaimTypes.Name, user!.UserName!));
        identity.AddClaims(roles.Select(role => new Claim(ClaimTypes.Role, role)));
        CurrentUser = new AuthenticatedUser(user.Id, user.UserName!, roles);
        return true;
    }

    public async Task RevokeCurrentAsync(ClaimsPrincipal principal, CancellationToken cancellationToken)
    {
        var id = Hash(principal.FindFirstValue("sid")!);
        var auditEvent = audit.Create(AuditCode.LogoutSucceeded, CurrentUser);
        await using (var transaction = await database.Database.BeginTransactionAsync(cancellationToken))
        {
            if (await RevokeAsync() == 0)
                return;
            if (await audit.CommitAsync(transaction, auditEvent, cancellationToken))
                return;
        }
        // The failed transaction rolled back. Revocation still takes priority over audit availability.
        await RevokeAsync();

        Task<int> RevokeAsync() =>
            database
                .AuthenticationSessions.Where(item => item.Id == id && item.RevokedAtUtc == null)
                .ExecuteUpdateAsync(
                    update => update.SetProperty(item => item.RevokedAtUtc, clock.GetUtcNow()),
                    cancellationToken
                );
    }

    // For coordinated account operations that deliberately bypass EF change tracking.
    public async Task RevokeAllAsync(string userId, CancellationToken cancellationToken = default)
    {
        var active = await database
            .AuthenticationSessions.Where(session => session.UserId == userId && session.RevokedAtUtc == null)
            .ToListAsync(cancellationToken);
        foreach (var session in active)
            session.RevokedAtUtc = clock.GetUtcNow();
        await database.SaveChangesAsync(cancellationToken);
    }
}
