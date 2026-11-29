using Aurevix.Api.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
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
    LoginFailureWork failureWork) : ControllerBase
{
    private IActionResult InvalidLogin() => Unauthorized(new { message = "Invalid username or password." });

    [HttpPost("login")]
    [AllowAnonymous]
    [EnableRateLimiting(AuthenticationPolicies.LoginRateLimit)]
    public async Task<IActionResult> Login([FromBody] LoginRequest request, CancellationToken cancellationToken)
    {
        var user = await users.FindByNameAsync(request.Username.Trim());
        if (user is null || !user.IsActive || await users.IsLockedOutAsync(user))
        {
            failureWork.Verify(request.Password);
            return InvalidLogin();
        }
        if (!await users.CheckPasswordAsync(user, request.Password))
        {
            var failed = await users.AccessFailedAsync(user);
            if (!failed.Succeeded) return StatusCode(503, new { message = "Unable to complete login." });
            return InvalidLogin();
        }
        // No supported MFA challenge exists in Phase 1. Never bypass it.
        var roles = await users.GetRolesAsync(user);
        if (user.TwoFactorEnabled || roles.Count == 0 || string.IsNullOrEmpty(user.SecurityStamp))
            return InvalidLogin();
        var reset = await users.ResetAccessFailedCountAsync(user);
        if (!reset.Succeeded) return StatusCode(503, new { message = "Unable to complete login." });
        return Ok(await sessions.CreateAsync(user, roles, cancellationToken));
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
    public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordRequest request)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId)) return Unauthorized();
        var user = await users.FindByIdAsync(userId);
        if (user is null || !user.IsActive || await users.IsLockedOutAsync(user)) return Unauthorized();

        var result = await users.ChangePasswordAsync(user, request.CurrentPassword, request.NewPassword);
        if (result.Succeeded) return NoContent();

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
