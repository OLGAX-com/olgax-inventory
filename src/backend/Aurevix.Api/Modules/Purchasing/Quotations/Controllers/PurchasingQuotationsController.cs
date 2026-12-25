using System.Security.Claims;
using Aurevix.Api.Auth;
using Aurevix.Api.Modules.Purchasing.Quotations.Contracts;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Purchasing.Quotations;

[ApiController]
[Route("api/purchasing/quotations")]
[Authorize(Roles = SystemRoles.PurchasingManager)]
public sealed class PurchasingQuotationsController(PurchasingQuotationService service) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<PurchasingQuotationResponse>>> Get(
        [FromQuery] string? search,
        [FromQuery] string? supplierId,
        [FromQuery] string? productId,
        [FromQuery] string? currency,
        CancellationToken cancellationToken
    ) => Ok(await service.GetAsync(CurrentUserId(), search, supplierId, productId, currency, cancellationToken));

    [HttpPost]
    public async Task<ActionResult<PurchasingQuotationResponse>> Create(
        [FromBody] PurchasingQuotationRequest request,
        CancellationToken cancellationToken
    )
    {
        try
        {
            var result = await service.CreateAsync(CurrentUserId(), request, cancellationToken);
            return CreatedAtAction(nameof(GetById), new { id = result.Id }, result);
        }
        catch (PurchasingQuotationValidationException error)
        {
            return ValidationErrors(error.Errors);
        }
        catch (PurchasingQuotationActorNotFoundException)
        {
            return ActorNotFound();
        }
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<PurchasingQuotationResponse>> GetById(Guid id, CancellationToken cancellationToken)
    {
        try
        {
            return Ok(await service.GetAsync(id, CurrentUserId(), cancellationToken));
        }
        catch (PurchasingQuotationNotFoundException)
        {
            return NotFound();
        }
    }

    [HttpGet("{id:guid}/history")]
    public async Task<ActionResult<IReadOnlyList<PurchasingQuotationHistoryResponse>>> GetHistory(
        Guid id,
        CancellationToken cancellationToken
    )
    {
        try
        {
            return Ok(await service.GetHistoryAsync(id, CurrentUserId(), cancellationToken));
        }
        catch (PurchasingQuotationNotFoundException)
        {
            return NotFound();
        }
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<PurchasingQuotationResponse>> Update(
        Guid id,
        [FromQuery] int revision,
        [FromBody] PurchasingQuotationRequest request,
        CancellationToken cancellationToken
    )
    {
        if (revision < 1)
            return ValidationErrors(
                new Dictionary<string, string[]> { ["revision"] = ["A positive revision is required."] }
            );
        try
        {
            return Ok(await service.UpdateAsync(id, CurrentUserId(), revision, request, cancellationToken));
        }
        catch (PurchasingQuotationValidationException error)
        {
            return ValidationErrors(error.Errors);
        }
        catch (PurchasingQuotationNotFoundException)
        {
            return NotFound();
        }
        catch (PurchasingQuotationActorNotFoundException)
        {
            return ActorNotFound();
        }
        catch (DbUpdateConcurrencyException)
        {
            return Conflict(
                new ProblemDetails { Status = 409, Title = "The quotation record changed. Reload it before editing." }
            );
        }
    }

    private string CurrentUserId() =>
        User.FindFirstValue(ClaimTypes.NameIdentifier)
        ?? throw new InvalidOperationException("Authenticated user ID claim is missing.");

    private ObjectResult ActorNotFound() =>
        Problem(statusCode: 409, title: "The authenticated Purchasing user could not be recorded.");

    private BadRequestObjectResult ValidationErrors(IEnumerable<KeyValuePair<string, string[]>> errors)
    {
        foreach (var (field, messages) in errors)
        foreach (var message in messages)
            ModelState.AddModelError(field, message);
        return BadRequest(new ValidationProblemDetails(ModelState));
    }
}
