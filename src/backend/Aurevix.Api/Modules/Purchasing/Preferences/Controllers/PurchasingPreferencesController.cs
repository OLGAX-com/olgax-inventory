using System.Security.Claims;
using Aurevix.Api.Auth;
using Aurevix.Api.Modules.Purchasing.Preferences.Contracts;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Purchasing.Preferences;

[ApiController]
[Route("api/purchasing/preferences")]
[Authorize(Roles = SystemRoles.PurchasingManager)]
public sealed class PurchasingPreferencesController(PurchasingPreferenceService service) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<PurchasingPreferenceResponse>> Get(CancellationToken cancellationToken) =>
        Ok(await service.GetAsync(CurrentUserId(), cancellationToken));

    [HttpPut]
    public async Task<ActionResult<PurchasingPreferenceResponse>> Save(
        [FromBody] PurchasingPreferenceRequest request,
        CancellationToken cancellationToken
    )
    {
        try
        {
            return Ok(await service.SaveAsync(CurrentUserId(), request, cancellationToken));
        }
        catch (PurchasingPreferenceValidationException error)
        {
            foreach (var (field, messages) in error.Errors)
            foreach (var message in messages)
                ModelState.AddModelError(field, message);
            return BadRequest(new ValidationProblemDetails(ModelState));
        }
        catch (DbUpdateConcurrencyException)
        {
            return Conflict(
                new ProblemDetails { Status = 409, Title = "These preferences changed. Reload before saving." }
            );
        }
    }

    private string CurrentUserId() =>
        User.FindFirstValue(ClaimTypes.NameIdentifier)
        ?? throw new InvalidOperationException("Authenticated user ID claim is missing.");
}
