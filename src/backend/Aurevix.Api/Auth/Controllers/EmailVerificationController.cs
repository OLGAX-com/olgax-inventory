using Aurevix.Api.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Controllers;

[ApiController]
[Route("api/auth/email-verification")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class EmailVerificationController(EmailVerificationService verification, Aurevix.Api.Data.ApplicationDbContext database,
    UserManager<ApplicationUser> users, IConfiguration configuration, TimeProvider clock) : ControllerBase
{
    [Authorize]
    [HttpPost("send")]
    public async Task<IActionResult> Send(CancellationToken cancellationToken)
    {
        var id = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
        var user = id is null ? null : await users.FindByIdAsync(id);
        if (user is null || string.IsNullOrWhiteSpace(user.Email)) return BadRequest(new { message = "A work email is not assigned to this account." });
        var secret = configuration["Security:OtpHmacSecret"] ?? throw new InvalidOperationException("OTP secret is not configured.");
        await verification.SendAsync(user, secret, cancellationToken);
        return Ok(new { message = "If the account email is eligible, a verification code has been sent." });
    }

    [Authorize]
    [HttpPost("verify")]
    public async Task<IActionResult> Verify([FromBody] EmailVerificationVerifyRequest request, CancellationToken cancellationToken)
    {
        var id = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
        var user = id is null ? null : await users.FindByIdAsync(id);
        if (user is null || !user.IsActive || string.IsNullOrWhiteSpace(user.NormalizedEmail)) return Unauthorized();
        if (!Guid.TryParseExact(request.ChallengeId, "N", out var challengeId)
            || !System.Text.RegularExpressions.Regex.IsMatch(request.Code, @"^\d{6}$"))
            return BadRequest(new { message = "The verification code is invalid or expired." });
        await using var transaction = await database.Database.BeginTransactionAsync(cancellationToken);
        var challenge = await database.VerificationChallenges.SingleOrDefaultAsync(item => item.Id == challengeId, cancellationToken);
        if (challenge is null || challenge.Purpose != VerificationPurpose.EmailVerification
            || challenge.UserId != user.Id || challenge.NormalizedEmail != user.NormalizedEmail
            || challenge.ConsumedAtUtc != null || challenge.InvalidatedAtUtc != null
            || challenge.ExpiresAtUtc <= clock.GetUtcNow())
            return BadRequest(new { message = "The verification code is invalid or expired." });
        if (challenge.AttemptCount >= 5) return BadRequest(new { message = "Too many attempts. Request a new code." });
        var secret = configuration["Security:OtpHmacSecret"] ?? throw new InvalidOperationException("OTP secret is not configured.");
        using var hmac = new System.Security.Cryptography.HMACSHA256(System.Text.Encoding.UTF8.GetBytes(secret));
        var digest = System.Convert.ToHexString(hmac.ComputeHash(System.Text.Encoding.UTF8.GetBytes($"{challenge.Id:N}|{challenge.UserId}|{challenge.Purpose}|{challenge.NormalizedEmail}|{request.Code}")));
        if (!System.Security.Cryptography.CryptographicOperations.FixedTimeEquals(System.Convert.FromHexString(digest), System.Convert.FromHexString(challenge.CodeDigest)))
        {
            challenge.AttemptCount++;
            await database.SaveChangesAsync(cancellationToken); await transaction.CommitAsync(cancellationToken);
            return BadRequest(new { message = "The verification code is invalid or expired." });
        }
        challenge.AttemptCount++; challenge.ConsumedAtUtc = clock.GetUtcNow();
        user.EmailConfirmed = true;
        var confirmed = await users.UpdateAsync(user);
        if (!confirmed.Succeeded) return BadRequest(new { message = "The work email could not be verified." });
        await database.SaveChangesAsync(cancellationToken); await transaction.CommitAsync(cancellationToken);
        await database.AuditEvents.AddAsync(new AuditEvent { Id = Guid.NewGuid(), OccurredAtUtc = clock.GetUtcNow().UtcDateTime,
            Code = AuditCode.EmailVerified.ToString(), Category = "accounts", Outcome = "succeeded", ActorUserId = user.Id,
            ActorDisplay = user.UserName ?? "Account", TargetType = "UserAccount", TargetId = user.Id, CorrelationId = Guid.NewGuid().ToString("N") }, cancellationToken);
        await database.SaveChangesAsync(cancellationToken);
        return Ok(new { message = "Work email verified successfully." });
    }
}

public sealed class EmailVerificationVerifyRequest
{
    public string ChallengeId { get; set; } = "";
    public string Code { get; set; } = "";
}
