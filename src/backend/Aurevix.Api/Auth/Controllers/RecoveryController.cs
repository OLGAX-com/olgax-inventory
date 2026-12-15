using Aurevix.Api.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Aurevix.Api.Controllers;

[ApiController, AllowAnonymous, EnableRateLimiting(AuthenticationPolicies.VerificationRateLimit)]
[Route("api/auth/forgot-password")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class RecoveryController(RecoveryService recovery) : ControllerBase
{
    [HttpPost("request")]
    public async Task<IActionResult> RequestChallenge(RegisteredEmailRequest request, CancellationToken ct)
    {
        var message = await recovery.RequestAsync(request.Email, ct);
        return Ok(new CodeResponse(message));
    }

    [HttpPost("reset")]
    public async Task<IActionResult> Reset(ResetPasswordRequest request, CancellationToken ct)
    {
        var error = await recovery.ResetAsync(request, ct);
        return error == null ? Ok(new { message = RecoveryService.Success }) : BadRequest(new { message = error });
    }
}
