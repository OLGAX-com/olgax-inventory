using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using System.Text.Json;
using System.Text.Json.Serialization;
using Aurevix.Api.Auth;
using Microsoft.AspNetCore.RateLimiting;
using Aurevix.Api.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Branch;

public record PersonalDetails(
    [MaxLength(120)] string FirstName, [MaxLength(120)] string MiddleName, [MaxLength(120)] string LastName,
    [Required,MaxLength(120)] string DisplayName, DateOnly? Dob, [MaxLength(40)] string Nic,
    [MaxLength(60)] string Gender, [MaxLength(120)] string Hometown, [MaxLength(3)] string Age,
    [EmailAddress, MaxLength(200)] string? Email, [MaxLength(40)] string Phone, [MaxLength(300)] string Address,
    [MaxLength(120)] string City, [MaxLength(120)] string Province, [MaxLength(7000000)] string Photo);

[ApiController, Authorize(Roles="BranchManager,BranchStaff"), Route("api/branch/personal-details")]
public sealed class BranchProfileController(ApplicationDbContext db) : ControllerBase
{
    private IQueryable<BranchMember> Member => db.BranchMembers.Where(m => m.UserId == User.FindFirstValue(ClaimTypes.NameIdentifier) &&
        m.User.IsActive && m.Location.Status == "Active" && m.Location.Type == "Branch");

    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        var member = await Member.Select(x=>new { x.ProfileDetails, x.User.FullName, x.User.UserName }).SingleOrDefaultAsync(ct);
        if (member == null) return Forbid();
        var details = member.ProfileDetails == null ? null : JsonSerializer.Deserialize<PersonalDetails>(member.ProfileDetails);
        return Ok(new { details, displayName = member.FullName ?? member.UserName });
    }

    [JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
    public sealed record RenameRequest([Required, MaxLength(120)] string DisplayName);

    // A Settings save must not replace personal details, the photo or the Identity email.
    [HttpPatch, EnableRateLimiting(AuthenticationPolicies.ProfileUpdateRateLimit)]
    public async Task<IActionResult> Rename(RenameRequest input, CancellationToken ct)
    {
        var member = await Member.Include(x => x.User).SingleOrDefaultAsync(ct);
        if (member is null) return Forbid();
        member.User.FullName = input.DisplayName.Trim();
        // PersonalProfile reads the current display name from Identity, even with no details.
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    [HttpPut, RequestSizeLimit(7500000)]
    public async Task<IActionResult> Put(PersonalDetails input, CancellationToken ct)
    {
        var member = await Member.Include(x=>x.User).SingleOrDefaultAsync(ct);
        if (member == null) return Forbid();
        if (input.Dob > DateOnly.FromDateTime(DateTime.UtcNow) || !ValidPhoto(input.Photo))
            return BadRequest("Check date of birth and JPEG/PNG photo (maximum 5 MB).");
        member.User.FullName = input.DisplayName.Trim();
        member.ProfileDetails = JsonSerializer.Serialize(input);
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    private static bool ValidPhoto(string photo)
    {
        if (photo.Length == 0) return true;
        var png = photo.StartsWith("data:image/png;base64,", StringComparison.Ordinal);
        if (!png && !photo.StartsWith("data:image/jpeg;base64,", StringComparison.Ordinal)) return false;
        try
        {
            var bytes = Convert.FromBase64String(photo[(photo.IndexOf(',')+1)..]);
            return bytes.Length <= 5*1024*1024 && (png ? bytes.AsSpan().StartsWith(new byte[]{137,80,78,71,13,10,26,10})
                : bytes.AsSpan().StartsWith(new byte[]{255,216,255}));
        }
        catch (FormatException) { return false; }
    }
}
