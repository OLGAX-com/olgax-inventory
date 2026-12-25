using Aurevix.Api.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Aurevix.Api.Controllers;

[ApiController, Authorize]
[Route("api/auth/email-verification")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class EmailVerificationController(EmailVerificationService verification) : ControllerBase
{
    [HttpPost("~/api/auth/setup/password"), AllowSetup]
    [EnableRateLimiting(AuthenticationPolicies.PasswordChangeRateLimit)]
    public async Task<IActionResult> ChangeTemporary(SetupPasswordRequest request, CancellationToken ct) =>
        Continue(await verification.ChangeTemporaryAsync(request, ct));

    [HttpPost("send"), AllowSetup, EnableRateLimiting(AuthenticationPolicies.VerificationRateLimit)]
    public async Task<IActionResult> Send(RegisteredEmailRequest request, CancellationToken ct) =>
        Delivery(await verification.SendAsync(request.Email, ct));

    [HttpPost("verify"), AllowSetup, EnableRateLimiting(AuthenticationPolicies.VerificationRateLimit)]
    public async Task<IActionResult> Verify(VerifyCodeRequest request, CancellationToken ct) =>
        Continue(await verification.VerifyAsync(request.Code, request.Email, ct));

    // Full sessions only. An address may confirm the registered one or start registration if it is missing.
    [HttpGet("me")]
    public async Task<IActionResult> Status(CancellationToken ct) =>
        await verification.StatusAsync(ct) is { } status ? Ok(status) : Unauthorized();

    [HttpPost("me/send"), EnableRateLimiting(AuthenticationPolicies.VerificationRateLimit)]
    public async Task<IActionResult> SendMine(SendMyEmailCodeRequest request, CancellationToken ct)
    {
        var result = await verification.SendMineAsync(request.Email, ct);
        if (result.Error is not null)
            return BadRequest(new { message = result.Error });
        if (result.Delivery != DeliveryResult.Sent)
            return Delivery(result.Delivery);

        return Ok(
            new EmailVerificationCodeResponse(
                "Check your email for a six-digit verification code.",
                VerificationCodeService.CooldownSeconds,
                result.MaskedEmail!
            )
        );
    }

    [HttpPost("me/verify"), EnableRateLimiting(AuthenticationPolicies.VerificationRateLimit)]
    public async Task<IActionResult> VerifyMine(VerifyMyEmailRequest request, CancellationToken ct)
    {
        var result = await verification.VerifyMineAsync(request.Code, request.Email, ct);
        return result.Session is { } session
            ? AuthController.SessionResponse(Response, session with { Message = "Email verified successfully." })
            : Continue(result);
    }

    private IActionResult Delivery(DeliveryResult? delivery) =>
        delivery switch
        {
            null => BadRequest(new { message = EmailVerificationService.UnavailableEmail }),
            DeliveryResult.Limited => StatusCode(429, new { message = "Please wait before requesting another code." }),
            DeliveryResult.Sent => Ok(
                new CodeResponse(
                    "Check your registered email for a six-digit code.",
                    VerificationCodeService.CooldownSeconds
                )
            ),
            DeliveryResult.AddressUnavailable => BadRequest(
                new { message = EmailVerificationService.EmailAddressUnavailable }
            ),
            _ => StatusCode(503, new { message = "Email delivery is temporarily unavailable." }),
        };

    private IActionResult Continue(SetupResult result) =>
        result.Error != null
            ? BadRequest(new { message = result.Error })
            : AuthController.SessionResponse(Response, result.Session);
}
