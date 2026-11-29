using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;
using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace Aurevix.Api.Controllers;

[ApiController]
[Route("api/auth")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public class AuthController(
    UserManager<ApplicationUser> users,
    AuthenticationSessionService sessions,
    LoginFailureWork failureWork,
    ApplicationDbContext database,
    AuditEventWriter audit) : ControllerBase
{
    private async Task<IActionResult> InvalidLoginAsync(CancellationToken cancellationToken,
        AuditCode code = AuditCode.LoginRejected, string? affectedUserId = null)
    {
        await audit.RecordAsync(audit.Create(code, affectedUserId: affectedUserId), cancellationToken);
        return Unauthorized(new { message = "Invalid username or password." });
    }

    [HttpPost("login")]
    [AllowAnonymous]
    [EnableRateLimiting(AuthenticationPolicies.LoginRateLimit)]
    public async Task<IActionResult> Login([FromBody] LoginRequest request, CancellationToken cancellationToken)
    {
        var user = await users.FindByNameAsync(request.Username.Trim());
        if (user is null || !user.IsActive || await users.IsLockedOutAsync(user))
        {
            failureWork.Verify(request.Password);
            return await InvalidLoginAsync(cancellationToken);
        }
        if (!await users.CheckPasswordAsync(user, request.Password))
        {
            var failed = await users.AccessFailedAsync(user);
            if (!failed.Succeeded) return StatusCode(503, new { message = "Unable to complete login." });
            if (await users.IsLockedOutAsync(user))
                await audit.RecordAsync(audit.Create(AuditCode.AccountLocked,
                    affectedUserId: user.Id), cancellationToken);
            return await InvalidLoginAsync(cancellationToken);
        }
        // No supported MFA challenge exists in Phase 1. Never bypass it.
        var roles = await users.GetRolesAsync(user);
        if (user.TwoFactorEnabled)
            return await InvalidLoginAsync(cancellationToken, AuditCode.MfaRequired, user.Id);
        if (roles.Count == 0 || string.IsNullOrEmpty(user.SecurityStamp))
            return await InvalidLoginAsync(cancellationToken);
        var reset = await users.ResetAccessFailedCountAsync(user);
        if (!reset.Succeeded) return StatusCode(503, new { message = "Unable to complete login." });
        var login = await sessions.CreateAsync(user, roles, cancellationToken);
        return login is null ? StatusCode(503, new { message = "Unable to complete login." }) : Ok(login);
    }

    [HttpGet("me")]
    [Authorize]
    public IActionResult GetCurrentUser() => sessions.CurrentUser is { } user ? Ok(user) : Unauthorized();

    [HttpPost("logout")]
    [Authorize]
    public async Task<IActionResult> Logout(CancellationToken cancellationToken)
    {
        await sessions.RevokeCurrentAsync(User, cancellationToken);
        return NoContent();
    }

    [HttpPost("change-password")]
    [Authorize]
    [EnableRateLimiting(AuthenticationPolicies.PasswordChangeRateLimit)]
    public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordRequest request, CancellationToken cancellationToken)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId)) return Unauthorized();
        var user = await users.FindByIdAsync(userId);
        if (user is null || !user.IsActive || await users.IsLockedOutAsync(user)) return Unauthorized();

        await using var transaction = await database.Database.BeginTransactionAsync(cancellationToken);
        var result = await users.ChangePasswordAsync(user, request.CurrentPassword, request.NewPassword);
        if (result.Succeeded)
            return await audit.CommitAsync(transaction, audit.Create(AuditCode.PasswordChanged, sessions.CurrentUser), cancellationToken)
                ? NoContent() : StatusCode(503, new { message = "Unable to change password." });

        var currentPasswordFailed = result.Errors.Any(error => error.Code == "PasswordMismatch");
        return BadRequest(new { message = currentPasswordFailed
            ? "The current password is incorrect."
            : "The new password does not meet the account password requirements." });
    }
}

public class LoginRequest
{
    [Required, StringLength(256)]
    public string Username { get; set; } = string.Empty;

    [Required, StringLength(1024)]
    public string Password { get; set; } = string.Empty;
}

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed class ChangePasswordRequest
{
    [Required, StringLength(1024)]
    public string CurrentPassword { get; set; } = string.Empty;

    [Required, StringLength(1024)]
    public string NewPassword { get; set; } = string.Empty;
}
