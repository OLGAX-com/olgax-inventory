using Aurevix.Api.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Aurevix.Api.Controllers;

[ApiController]
[Route("api/auth/forgot-password")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class RecoveryController(RecoveryService recovery, IConfiguration configuration) : ControllerBase
{
    [AllowAnonymous]
    [HttpPost("request")]
    public async Task<IActionResult> RequestChallenge([FromBody] ForgotPasswordRequestRequest request, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.Email) || request.Email.Length > 254) return Ok(new { message = recovery.GenericMessage });
        try
        {
            var result = await recovery.RequestAsync(request.Email, configuration, cancellationToken);
            Response.Headers.RetryAfter = result.RetryAfterSeconds.ToString(System.Globalization.CultureInfo.InvariantCulture);
            return Ok(new { message = result.Message, challengeId = result.ChallengeId, resendCooldownSeconds = result.RetryAfterSeconds });
        }
        catch (InvalidOperationException)
        {
            return StatusCode(503, new { message = "Password recovery is temporarily unavailable. Please try again later." });
        }
        catch
        {
            return StatusCode(503, new { message = "Password recovery is temporarily unavailable. Please try again later." });
        }
    }

    [AllowAnonymous]
    [HttpPost("verify")]
    public async Task<IActionResult> Verify([FromBody] ForgotPasswordVerifyRequest request, CancellationToken cancellationToken)
    {
        var result = await recovery.VerifyAsync(request.ChallengeId, request.Code, configuration, cancellationToken);
        return result.Succeeded
            ? Ok(new { resetTicket = result.ResetTicket, expiresInSeconds = result.ExpiresInSeconds })
            : BadRequest(new { message = result.Message });
    }

    [AllowAnonymous]
    [HttpPost("reset")]
    public async Task<IActionResult> Reset([FromBody] ForgotPasswordResetRequest request, CancellationToken cancellationToken)
    {
        var result = await recovery.ResetAsync(request.ResetTicket, request.NewPassword, cancellationToken);
        return result.Succeeded ? Ok(new { message = result.Error }) : BadRequest(new { message = result.Error });
    }
}

public sealed class ForgotPasswordRequestRequest { public string Email { get; set; } = ""; }
public sealed class ForgotPasswordVerifyRequest { public string ChallengeId { get; set; } = ""; public string Code { get; set; } = ""; }
public sealed class ForgotPasswordResetRequest { public string ResetTicket { get; set; } = ""; public string NewPassword { get; set; } = ""; public string ConfirmPassword { get; set; } = ""; }
