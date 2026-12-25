using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using System.Text.Json.Serialization;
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
        if (login.SetupStep is null && login.User.Roles is ["Supplier"])
            response.Cookies.Append(SupplierCookie, login.AccessToken, SupplierCookieOptions());
        else
            response.Cookies.Delete(SupplierCookie, SupplierCookieOptions());

        if (login.SetupStep is null && login.User.Roles is ["PurchasingManager"])
            response.Cookies.Append(PurchasingCookie, login.AccessToken, PurchasingCookieOptions());
        else
            response.Cookies.Delete(PurchasingCookie, PurchasingCookieOptions());

        if (login.SetupStep is null && login.User.Roles.Contains("Admin", StringComparer.Ordinal))
            response.Cookies.Append(AdminCookie, login.AccessToken, AdminCookieOptions());
        else
            response.Cookies.Delete(AdminCookie, AdminCookieOptions());

        if (login.SetupStep is null && login.User.Roles is ["BranchManager" or "BranchStaff"])
        {
            response.Cookies.Append(BranchCookie, login.AccessToken, BranchCookieOptions());
            response.Cookies.Delete(WarehouseCookie, WarehouseCookieOptions());
        }
        else if (login.SetupStep is null && login.User.Roles is ["WarehouseManager" or "WarehouseStaff"])
        {
            response.Cookies.Delete(BranchCookie, BranchCookieOptions());
            response.Cookies.Append(WarehouseCookie, login.AccessToken, WarehouseCookieOptions());
        }
        else
        {
            response.Cookies.Delete(BranchCookie, BranchCookieOptions());
            response.Cookies.Delete(WarehouseCookie, WarehouseCookieOptions());
        }
        return new OkObjectResult(login);
    }

    internal const string BranchCookie = "aurevix-branch-session";
    internal const string SupplierCookie = "aurevix-supplier-session";
    internal const string PurchasingCookie = "aurevix-purchasing-session";
    internal const string WarehouseCookie = "aurevix-warehouse-session";
    internal const string AdminCookie = "aurevix-admin-session";

    private static CookieOptions BranchCookieOptions() =>
        new()
        {
            HttpOnly = true,
            Secure = true,
            SameSite = SameSiteMode.Strict,
            Path = "/api/auth/branch-session",
        };

    private static CookieOptions SupplierCookieOptions() =>
        new()
        {
            HttpOnly = true,
            Secure = true,
            SameSite = SameSiteMode.Strict,
            Path = "/api/auth/supplier-session",
        };

    private static CookieOptions PurchasingCookieOptions() =>
        new()
        {
            HttpOnly = true,
            Secure = true,
            SameSite = SameSiteMode.Strict,
            Path = "/api/auth/purchasing-session",
        };

    private static CookieOptions WarehouseCookieOptions() =>
        new()
        {
            HttpOnly = true,
            Secure = true,
            SameSite = SameSiteMode.Strict,
            Path = "/api/auth/warehouse-session",
        };

    private static CookieOptions AdminCookieOptions() =>
        new()
        {
            HttpOnly = true,
            Secure = true,
            SameSite = SameSiteMode.Strict,
            Path = "/api/auth/admin-session",
        };

    [HttpPost("branch-session"), Authorize(Roles = "BranchManager,BranchStaff")]
    public IActionResult RestoreBranchSession() => RestoreSession(BranchCookie);

    [HttpPost("warehouse-session"), Authorize(Roles = "WarehouseManager,WarehouseStaff")]
    public IActionResult RestoreWarehouseSession() => RestoreSession(WarehouseCookie);

    [HttpPost("supplier-session"), Authorize(Roles = "Supplier")]
    public IActionResult RestoreSupplierSession() => RestoreSession(SupplierCookie);

    [HttpPost("purchasing-session"), Authorize(Roles = "PurchasingManager")]
    public IActionResult RestorePurchasingSession() => RestoreSession(PurchasingCookie);

    [HttpPost("admin-session"), Authorize(Policy = AuthenticationPolicies.AdminAccess)]
    public IActionResult RestoreAdminSession() => RestoreSession(AdminCookie);

    private IActionResult RestoreSession(string cookie)
    {
        if (
            Request.Headers["X-Aurevix-Restore"] != "1"
            || !Request.Cookies.TryGetValue(cookie, out var token)
            || Request.Headers.ContainsKey("Authorization")
            || sessions.CurrentUser is not { } user
        )
            return Unauthorized();
        var expires = User.FindFirstValue("exp");
        if (!long.TryParse(expires, out var timestamp))
            return Unauthorized();
        return Ok(
            new LoginResponse(
                "Session restored.",
                token,
                DateTimeOffset.FromUnixTimeSeconds(timestamp).UtcDateTime,
                user
            )
        );
    }

    [HttpGet("me")]
    [Authorize]
    public IActionResult GetCurrentUser() => sessions.CurrentUser is { } user ? Ok(user) : Unauthorized();

    [HttpPost("logout"), AllowSetup]
    [Authorize]
    public async Task<IActionResult> Logout(CancellationToken cancellationToken)
    {
        Response.Cookies.Delete(BranchCookie, BranchCookieOptions());
        Response.Cookies.Delete(WarehouseCookie, WarehouseCookieOptions());
        Response.Cookies.Delete(SupplierCookie, SupplierCookieOptions());
        Response.Cookies.Delete(PurchasingCookie, PurchasingCookieOptions());
        Response.Cookies.Delete(AdminCookie, AdminCookieOptions());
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
    [Authorize(Roles = "BranchManager")]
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
            {
                await sessions.RevokeAllAsync(userId, cancellationToken);
                Response.Cookies.Delete(BranchCookie, BranchCookieOptions());
            }
            Response.Cookies.Delete(WarehouseCookie, WarehouseCookieOptions());
            Response.Cookies.Delete(SupplierCookie, SupplierCookieOptions());
            Response.Cookies.Delete(PurchasingCookie, PurchasingCookieOptions());
            Response.Cookies.Delete(AdminCookie, AdminCookieOptions());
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
