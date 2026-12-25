using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using System.Text.Json.Serialization;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Aurevix.Api.Controllers;

[ApiController]
[Route("api/admin/account-settings")]
[Authorize(Policy = AuthenticationPolicies.AdminAccess)]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class AdminAccountSettingsController(
    UserManager<ApplicationUser> users,
    ApplicationDbContext database,
    AuthenticationSessionService sessions,
    AuditEventWriter audit
) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<AccountProfileResponse>> Get()
    {
        var user = await CurrentUserAsync();
        if (user is null)
            return Unauthorized();
        return Ok(
            new AccountProfileResponse(
                user.FullName ?? string.Empty,
                user.UserName ?? string.Empty,
                user.Email ?? string.Empty,
                user.PhoneNumber ?? string.Empty
            )
        );
    }

    [HttpPut("profile")]
    [EnableRateLimiting(AuthenticationPolicies.ProfileUpdateRateLimit)]
    public async Task<IActionResult> UpdateProfile(
        [FromBody] UpdateAccountProfileRequest request,
        CancellationToken cancellationToken
    )
    {
        var user = await CurrentUserAsync();
        if (user is null)
            return Unauthorized();

        var fullName = request.FullName.Trim();
        var phone = request.PhoneNumber?.Trim() ?? string.Empty;
        if (
            phone.Length > 30
            || phone.Length > 0
                && (
                    !System.Text.RegularExpressions.Regex.IsMatch(phone, @"^\+?[\d\s().-]+$")
                    || phone.Count(char.IsDigit) < 7
                )
        )
            return BadRequest(
                new { message = "Enter a valid phone number with at least 7 digits, or leave it blank." }
            );

        var phoneChanged = user.PhoneNumber != (phone.Length == 0 ? null : phone);
        var fullNameChanged = user.FullName != fullName;
        if (!phoneChanged && !fullNameChanged)
            return NoContent();
        await using var transaction = await database.Database.BeginTransactionAsync(cancellationToken);
        user.FullName = fullName;
        user.PhoneNumber = phone.Length == 0 ? null : phone;
        if (phoneChanged)
            user.PhoneNumberConfirmed = false;
        var result = await users.UpdateAsync(user);
        if (result.Succeeded)
            return await audit.CommitAsync(
                transaction,
                audit.Create(AuditCode.ProfileUpdated, sessions.CurrentUser, fullNameChanged, phoneChanged),
                cancellationToken
            )
                ? NoContent()
                : StatusCode(503, new { message = "Unable to update profile." });
        if (result.Errors.Any(error => error.Code == "ConcurrencyFailure"))
            return Conflict(new { message = "This profile changed in another request. Reload and try again." });
        return BadRequest(new { message = "The profile could not be updated. Check the submitted values." });
    }

    private async Task<ApplicationUser?> CurrentUserAsync()
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId))
            return null;
        var user = await users.FindByIdAsync(userId);
        return user is { IsActive: true } ? user : null;
    }
}

public sealed record AccountProfileResponse(string FullName, string Username, string Email, string PhoneNumber);

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed class UpdateAccountProfileRequest
{
    [Required, StringLength(120, MinimumLength = 1)]
    public string FullName { get; set; } = string.Empty;

    [StringLength(30)]
    public string? PhoneNumber { get; set; }
}
