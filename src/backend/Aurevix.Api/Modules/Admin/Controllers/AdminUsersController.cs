using System.ComponentModel.DataAnnotations;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Controllers;

[ApiController]
[Route("api/admin/users")]
[Authorize(Policy = AuthenticationPolicies.AdminAccess)]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class AdminUsersController(UserManager<ApplicationUser> users, RoleManager<IdentityRole> roles,
    ApplicationDbContext database, AuthenticationSessionService sessions, EmailVerificationService emailVerification,
    IConfiguration configuration, AuditEventWriter audit) : ControllerBase
{
    private static readonly string[] AllowedRoles = ["BranchManager", "BranchStaff", "PurchasingManager", "WarehouseManager", "WarehouseStaff", "Supplier"];

    [HttpGet]
    public async Task<IActionResult> List(CancellationToken cancellationToken)
    {
        var result = new List<AdminUserResponse>();
        foreach (var user in await users.Users.AsNoTracking().OrderBy(user => user.UserName).ToListAsync(cancellationToken))
            result.Add(await ResponseAsync(user));
        return Ok(result);
    }

    [HttpGet("{id}")]
    public async Task<IActionResult> Get(string id)
    {
        var user = await users.FindByIdAsync(id); return user is null ? NotFound() : Ok(await ResponseAsync(user));
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateAdminUserRequest request, CancellationToken cancellationToken)
    {
        var validation = Validate(request.FullName, request.Username, request.WorkEmail, request.Role, request.TemporaryPassword, request.ConfirmTemporaryPassword);
        if (validation is not null) return BadRequest(new { message = validation });
        if (AllowedRoles.Contains(request.Role) == false) return BadRequest(new { message = "The assigned role is not permitted for user provisioning." });
        if (await users.FindByNameAsync(request.Username.Trim()) is not null) return Conflict(new { message = "This username is already in use." });
        var normalizedEmail = users.NormalizeEmail(request.WorkEmail.Trim())!;
        if (await users.Users.AnyAsync(user => user.NormalizedEmail == normalizedEmail)) return Conflict(new { message = "This work email is already registered." });

        await using var transaction = await database.Database.BeginTransactionAsync(cancellationToken);
        var user = new ApplicationUser
        {
            UserName = request.Username.Trim(), NormalizedUserName = users.NormalizeName(request.Username.Trim()),
            FullName = request.FullName.Trim(), Email = request.WorkEmail.Trim(), NormalizedEmail = normalizedEmail,
            EmailConfirmed = false, IsActive = request.AccountStatus == "Active", LockoutEnabled = true
        };
        var created = await users.CreateAsync(user, request.TemporaryPassword);
        if (!created.Succeeded) return BadRequest(new { message = "The account could not be created. " + string.Join(" ", created.Errors.Select(error => error.Description)) });
        var roleResult = await users.AddToRoleAsync(user, request.Role);
        if (!roleResult.Succeeded) { await transaction.RollbackAsync(cancellationToken); return BadRequest(new { message = "The account role could not be assigned." }); }
        await transaction.CommitAsync(cancellationToken);
        await audit.RecordAsync(audit.Create(AuditCode.AdminAccountCreated, sessions.CurrentUser, affectedUserId: user.Id), cancellationToken);
        try
        {
            await emailVerification.SendAsync(user, configuration["Security:OtpHmacSecret"] ?? throw new InvalidOperationException("OTP secret is not configured."), cancellationToken);
        }
        catch { /* Account creation remains successful; email delivery failure is reported by the verification send endpoint. */ }
        return StatusCode(201, await ResponseAsync(user));
    }

    [HttpPut("{id}")]
    public async Task<IActionResult> Update(string id, [FromBody] UpdateAdminUserRequest request, CancellationToken cancellationToken)
    {
        var user = await users.FindByIdAsync(id); if (user is null) return NotFound();
        if (string.IsNullOrWhiteSpace(request.FullName) || request.FullName.Length > 120) return BadRequest(new { message = "A valid full name is required." });
        if (!AllowedRoles.Contains(request.Role)) return BadRequest(new { message = "The assigned role is not permitted." });
        var normalizedEmail = users.NormalizeEmail(request.WorkEmail.Trim()) ?? "";
        if (await users.Users.AnyAsync(existing => existing.Id != id && existing.NormalizedEmail == normalizedEmail)) return Conflict(new { message = "This work email is already registered." });

        await using var transaction = await database.Database.BeginTransactionAsync(cancellationToken);
        var emailChanged = user.NormalizedEmail != normalizedEmail;
        user.FullName = request.FullName.Trim(); user.Email = request.WorkEmail.Trim(); user.NormalizedEmail = normalizedEmail;
        if (emailChanged) { user.EmailConfirmed = false; await InvalidateRecoveryAsync(user.Id, cancellationToken); }
        user.IsActive = request.AccountStatus == "Active";
        var updated = await users.UpdateAsync(user);
        if (!updated.Succeeded) return BadRequest(new { message = "The account could not be updated." });
        var current = await users.GetRolesAsync(user);
        if (current.Count == 1 && current[0] != request.Role) { await users.RemoveFromRolesAsync(user, current); await users.AddToRoleAsync(user, request.Role); }
        await transaction.CommitAsync(cancellationToken);
        await audit.RecordAsync(audit.Create(AuditCode.AdminAccountUpdated, sessions.CurrentUser, affectedUserId: user.Id), cancellationToken);
        if (emailChanged) await emailVerification.SendAsync(user, configuration["Security:OtpHmacSecret"] ?? throw new InvalidOperationException("OTP secret is not configured."), cancellationToken);
        return Ok(await ResponseAsync(user));
    }

    private async Task InvalidateRecoveryAsync(string userId, CancellationToken cancellationToken) => await database.VerificationChallenges.Where(challenge => challenge.UserId == userId)
        .ExecuteUpdateAsync(set => set.SetProperty(challenge => challenge.InvalidatedAtUtc, DateTimeOffset.UtcNow), cancellationToken);

    private async Task<AdminUserResponse> ResponseAsync(ApplicationUser user)
    {
        var role = (await users.GetRolesAsync(user)).SingleOrDefault(role => AllowedRoles.Contains(role)) ?? "";
        return new AdminUserResponse(user.Id, user.FullName ?? "", user.UserName ?? "", user.Email ?? "", role,
            user.IsActive ? "Active" : "Inactive", user.EmailConfirmed);
    }

    private static string? Validate(string fullName, string username, string email, string role, string password, string confirm)
    {
        if (fullName.Trim().Length is < 1 or > 120) return "A valid full name is required.";
        if (username.Trim().Length is < 3 or > 256) return "Username must be 3 to 256 characters.";
        if (!new EmailAddressAttribute().IsValid(email.Trim()) || email.Length > 254) return "A valid work email is required.";
        if (password.Length < 8 || password != confirm) return "The temporary passwords must match and meet the account password policy.";
        if (string.IsNullOrWhiteSpace(role)) return "A role is required.";
        return null;
    }
}

public sealed record AdminUserResponse(string Id, string FullName, string Username, string WorkEmail, string Role, string AccountStatus, bool EmailVerified);
public sealed class CreateAdminUserRequest
{
    [Required] public string FullName { get; set; } = "";
    [Required] public string Username { get; set; } = "";
    [Required] public string WorkEmail { get; set; } = "";
    [Required] public string Role { get; set; } = "";
    [Required] public string TemporaryPassword { get; set; } = "";
    [Required] public string ConfirmTemporaryPassword { get; set; } = "";
    [Required] public string AccountStatus { get; set; } = "Active";
}
public sealed class UpdateAdminUserRequest
{
    [Required] public string FullName { get; set; } = "";
    [Required] public string WorkEmail { get; set; } = "";
    [Required] public string Role { get; set; } = "";
    [Required] public string AccountStatus { get; set; } = "Active";
}
