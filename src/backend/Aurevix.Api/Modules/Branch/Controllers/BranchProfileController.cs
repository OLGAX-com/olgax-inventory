using System.Security.Claims;
using System.Text.Json;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Branch;

[ApiController, BranchConflicts, Authorize(Roles = SystemRoles.BranchUsers), Route("api/branch/personal-details")]
public sealed class BranchProfileController(ApplicationDbContext db, BranchWorkspaceService workspaces) : ControllerBase
{
    private IQueryable<BranchMember> Member => workspaces.Membership(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        var member = await Member
            .Select(x => new
            {
                x.ProfileDetails,
                x.User.FullName,
                x.User.UserName,
            })
            .SingleOrDefaultAsync(ct);
        if (member == null)
            return Forbid();
        var details =
            member.ProfileDetails == null ? null : JsonSerializer.Deserialize<PersonalDetails>(member.ProfileDetails);
        return Ok(new { details, displayName = member.FullName ?? member.UserName });
    }

    // A Settings rename must preserve the photo, personal details and registered email.
    [HttpPatch]
    [EnableRateLimiting(AuthenticationPolicies.ProfileUpdateRateLimit)]
    public async Task<IActionResult> UpdateName(BranchDisplayName input, CancellationToken ct)
    {
        var member = await Member.Include(x => x.User).SingleOrDefaultAsync(ct);
        if (member is null)
            return Forbid();

        member.User.FullName = input.DisplayName.Trim();
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    [HttpPut, RequestSizeLimit(7500000)]
    public async Task<IActionResult> Put(PersonalDetails input, CancellationToken ct)
    {
        var member = await Member.Include(x => x.User).SingleOrDefaultAsync(ct);
        if (member == null)
            return Forbid();
        if (input.Dob > DateOnly.FromDateTime(DateTime.UtcNow) || !ValidPhoto(input.Photo))
            return BadRequest("Check date of birth and JPEG/PNG photo (maximum 5 MB).");
        member.User.FullName = input.DisplayName.Trim();
        member.ProfileDetails = JsonSerializer.Serialize(input);
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    /// <summary>The text after "base64," must really start like a PNG or JPEG file.</summary>
    private static bool ValidPhoto(string photo)
    {
        if (photo.Length == 0)
            return true;
        var png = photo.StartsWith("data:image/png;base64,", StringComparison.Ordinal);
        if (!png && !photo.StartsWith("data:image/jpeg;base64,", StringComparison.Ordinal))
            return false;
        try
        {
            var bytes = Convert.FromBase64String(photo[(photo.IndexOf(',') + 1)..]);
            return bytes.Length <= BranchLimits.PhotoBytes
                && (
                    png
                        ? bytes.AsSpan().StartsWith(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 })
                        : bytes.AsSpan().StartsWith(new byte[] { 255, 216, 255 })
                );
        }
        catch (FormatException)
        {
            return false;
        }
    }
}
