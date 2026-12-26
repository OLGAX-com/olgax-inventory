using System.Security.Claims;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Controllers;

[ApiController]
[Route("api/auth")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public class AuthController(
    UserManager<ApplicationUser> users,
    AuthenticationSessionService sessions,
    LoginFailureWork failureWork,
    ApplicationDbContext database,
    AuditEventWriter audit
) : ControllerBase
{
    private async Task<IActionResult> InvalidLoginAsync(
        CancellationToken cancellationToken,
        AuditCode code = AuditCode.LoginRejected,
        string? affectedUserId = null
    )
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
            if (!failed.Succeeded)
                return StatusCode(503, new { message = "Unable to complete login." });
            if (await users.IsLockedOutAsync(user))
                await audit.RecordAsync(
                    audit.Create(AuditCode.AccountLocked, affectedUserId: user.Id),
                    cancellationToken
                );
            return await InvalidLoginAsync(cancellationToken);
        }
        // No supported MFA challenge exists in Phase 1. Never bypass it.
        var roles = await users.GetRolesAsync(user);
        if (user.TwoFactorEnabled)
            return await InvalidLoginAsync(cancellationToken, AuditCode.MfaRequired, user.Id);
        if (roles.Count == 0 || string.IsNullOrEmpty(user.SecurityStamp))
            return await InvalidLoginAsync(cancellationToken);
        var reset = await users.ResetAccessFailedCountAsync(user);
        if (!reset.Succeeded)
            return StatusCode(503, new { message = "Unable to complete login." });
        var login = await sessions.CreateAsync(user, roles, cancellationToken);
        return SessionResponse(Response, login);
    }

    internal static IActionResult SessionResponse(HttpResponse response, LoginResponse? login)
    {
        if (login is null)
            return new ObjectResult(new { message = "Please sign in again." }) { StatusCode = 503 };
        SessionCookies.Write(response, login);
        return new OkObjectResult(login);
    }

    [HttpPost("branch-session"), Authorize(Roles = SystemRoles.BranchUsers)]
    public IActionResult RestoreBranchSession() => RestoreSession();

    [HttpPost("warehouse-session"), Authorize(Roles = SystemRoles.WarehouseUsers)]
    public IActionResult RestoreWarehouseSession() => RestoreSession();

    [HttpPost("supplier-session"), Authorize(Roles = SystemRoles.Supplier)]
    public IActionResult RestoreSupplierSession() => RestoreSession();

    [HttpPost("purchasing-session"), Authorize(Roles = SystemRoles.PurchasingManager)]
    public IActionResult RestorePurchasingSession() => RestoreSession();

    [HttpPost("admin-session"), Authorize(Policy = AuthenticationPolicies.AdminAccess)]
    public IActionResult RestoreAdminSession() => RestoreSession();

    private IActionResult RestoreSession()
    {
        // The token was already validated from the same cookie. Here it only goes back to the page.
        if (
            SessionCookies.ReadRestoreToken(Request) is not { } token
            || sessions.CurrentUser is not { } user
            || !long.TryParse(User.FindFirstValue("exp"), out var expiresAt)
        )
            return Unauthorized();
        return Ok(
            new LoginResponse(
                "Session restored.",
                token,
                DateTimeOffset.FromUnixTimeSeconds(expiresAt).UtcDateTime,
                user
            )
        );
    }

    [HttpGet("me")]
    [Authorize]
    public IActionResult GetCurrentUser() => sessions.CurrentUser is { } user ? Ok(user) : Unauthorized();

    // Identity fields are private to Settings and do not belong in session replies.
    [HttpGet("me/settings")]
    [Authorize]
    public async Task<IActionResult> GetMySettings(CancellationToken ct)
    {
        if (sessions.CurrentUser is not { } actor)
            return Unauthorized();

        var profile = await database.Users
            .AsNoTracking()
            .Where(user => user.Id == actor.Id && user.IsActive && user.AccountSetup == AccountSetupState.Complete)
            .Select(user => new { user.FullName, user.Email })
            .SingleOrDefaultAsync(ct);
        if (profile is null)
            return Unauthorized();

        return Ok(new
        {
            actor.Id,
            actor.Username,
            actor.Roles,
            fullName = profile.FullName ?? "",
            email = profile.Email ?? "",
        });
    }

    [HttpPost("logout"), AllowSetup]
    [Authorize]
    public async Task<IActionResult> Logout(CancellationToken cancellationToken)
    {
        SessionCookies.DeleteAll(Response);
        await sessions.RevokeCurrentAsync(User, cancellationToken);
        return NoContent();
    }

    [HttpPost("change-password")]
    [Authorize]
    [EnableRateLimiting(AuthenticationPolicies.PasswordChangeRateLimit)]
    public async Task<IActionResult> ChangePassword(
        [FromBody] ChangePasswordRequest request,
        CancellationToken cancellationToken
    ) => await ChangePasswordAsync(request, cancellationToken, requireActiveBranch: false);

    [HttpPost("~/api/branch/me/change-password")]
    [Authorize(Roles = SystemRoles.BranchManager)]
    [EnableRateLimiting(AuthenticationPolicies.PasswordChangeRateLimit)]
    public async Task<IActionResult> ChangeBranchManagerPassword(
        [FromBody] ChangePasswordRequest request,
        CancellationToken cancellationToken
    ) => await ChangePasswordAsync(request, cancellationToken, requireActiveBranch: true);

    private async Task<IActionResult> ChangePasswordAsync(
        ChangePasswordRequest request,
        CancellationToken cancellationToken,
        bool requireActiveBranch
    )
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId))
            return Unauthorized();
        var user = await users.FindByIdAsync(userId);
        if (user is null || !user.IsActive || await users.IsLockedOutAsync(user))
            return Unauthorized();
        if (
            requireActiveBranch
            && !await database.BranchMembers.AnyAsync(
                member =>
                    member.UserId == userId
                    && member.User.IsActive
                    && member.Location.Type == "Branch"
                    && member.Location.Status == "Active",
                cancellationToken
            )
        )
            return Forbid();

        if (string.Equals(request.CurrentPassword, request.NewPassword, StringComparison.Ordinal))
            return BadRequest(new { message = VerificationCodeService.PasswordPolicy });

        await using var transaction = await database.Database.BeginTransactionAsync(cancellationToken);
        var result = await users.ChangePasswordAsync(user, request.CurrentPassword, request.NewPassword);
        if (result.Succeeded)
        {
            if (requireActiveBranch)
                await sessions.RevokeAllAsync(userId, cancellationToken);
            SessionCookies.DeleteAll(Response);
            return await audit.CommitAsync(
                transaction,
                audit.Create(AuditCode.PasswordChanged, sessions.CurrentUser),
                cancellationToken
            )
                ? NoContent()
                : StatusCode(503, new { message = "Unable to change password." });
        }

        var currentPasswordFailed = result.Errors.Any(error => error.Code == "PasswordMismatch");
        return BadRequest(
            new
            {
                message = currentPasswordFailed
                    ? "Current password is incorrect."
                    : VerificationCodeService.PasswordPolicy,
            }
        );
    }
}
