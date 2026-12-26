using System.Security.Claims;
using Aurevix.Api.Auth;
using Aurevix.Api.Modules.Purchasing.Orders.Contracts;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Purchasing.Orders;

/// <summary>
/// HTTP endpoints for draft purchase orders. Only Purchasing Managers can call them, and the service then
/// limits every record to the signed-in user.
/// </summary>
[ApiController]
[Route("api/purchasing/purchase-orders")]
[Authorize(Roles = SystemRoles.PurchasingManager)]
public sealed class PurchaseOrdersController(
    PurchaseOrderService service,
    PurchasingDemandService demand,
    PurchasingWarehouseReceiptService receiptService,
    ILogger<PurchaseOrdersController> logger
) : ControllerBase
{
    [HttpGet("stock-positions")]
    public Task<StockPosition[]> GetStock(CancellationToken ct) => demand.StockAsync(ct);

    [HttpGet("branch-requests")]
    public Task<BranchDemand[]> GetRequests(CancellationToken ct) => demand.RequestsAsync(ct);

    [HttpGet("replenishment-requests")]
    public Task<WarehouseReplenishmentDemand[]> GetReplenishmentRequests(CancellationToken ct) =>
        demand.ReplenishmentsAsync(ct);

    [HttpGet("regular-purchases")]
    public Task<WarehouseRegularPurchaseDemand[]> GetRegularPurchases(CancellationToken ct) =>
        demand.RegularPurchasesAsync(ct);

    [HttpPost("regular-purchases/{id:guid}/status")]
    public async Task<ActionResult<WarehouseRegularPurchaseDemand>> UpdateRegularPurchaseStatus(
        Guid id,
        [FromBody] UpdateReplenishmentStatusRequest request,
        CancellationToken ct
    )
    {
        var result = await demand.UpdateRegularPurchaseStatusAsync(id, request.Status, CurrentUserId(), ct);
        return result.Outcome switch
        {
            ReplenishmentStatusUpdateOutcome.Updated => Ok(result.Schedule),
            ReplenishmentStatusUpdateOutcome.NotFound => NotFound(),
            _ => ValidationErrors(
                new Dictionary<string, string[]> { ["status"] = ["Status must be In Progress or Approved."] }
            ),
        };
    }

    [HttpPost("replenishment-requests/{id:guid}/status")]
    public async Task<ActionResult<WarehouseReplenishmentDemand>> UpdateReplenishmentStatus(
        Guid id,
        [FromBody] UpdateReplenishmentStatusRequest request,
        CancellationToken ct
    )
    {
        var result = await demand.UpdateReplenishmentStatusAsync(id, request.Status, CurrentUserId(), ct);
        return result.Outcome switch
        {
            ReplenishmentStatusUpdateOutcome.Updated => Ok(result.Replenishment),
            ReplenishmentStatusUpdateOutcome.NotFound => NotFound(),
            ReplenishmentStatusUpdateOutcome.AlreadyReceived => Conflict(
                new ProblemDetails
                {
                    Status = 409,
                    Title = "This replenishment request has already been received by the warehouse.",
                }
            ),
            _ => ValidationErrors(
                new Dictionary<string, string[]> { ["status"] = ["Status must be In Progress or Approved."] }
            ),
        };
    }

    [HttpGet("receipts")]
    public async Task<ActionResult<IReadOnlyList<PurchasingWarehouseReceiptResponse>>> GetWarehouseReceipts(
        CancellationToken cancellationToken
    ) => Ok(await receiptService.GetOwnedReceiptsAsync(CurrentUserId(), cancellationToken));

    [HttpGet("references")]
    public ActionResult<PurchasingReferenceChoices> GetReferences()
    {
        try
        {
            return Ok(service.GetChoices());
        }
        catch (PurchasingReferenceUnavailableException)
        {
            return ReferencesUnavailable();
        }
    }

    [HttpGet("drafts")]
    public async Task<ActionResult<IReadOnlyList<PurchaseOrderResponse>>> GetDrafts(
        CancellationToken cancellationToken
    ) => Ok(await service.GetDraftsAsync(CurrentUserId(), cancellationToken));

    [HttpPost("drafts")]
    public async Task<ActionResult<PurchaseOrderResponse>> CreateDraft(
        [FromBody] DraftPurchaseOrderRequest request,
        CancellationToken cancellationToken
    )
    {
        try
        {
            var result = await service.CreateDraftAsync(CurrentUserId(), request, cancellationToken);
            return CreatedAtAction(nameof(GetDraft), new { id = result.Id }, result);
        }
        catch (PurchaseOrderValidationException error)
        {
            return ValidationErrors(error.Errors);
        }
        catch (PurchasingReferenceUnavailableException)
        {
            return ReferencesUnavailable();
        }
        catch (PurchaseOrderActorNotFoundException)
        {
            return ActorNotFound();
        }
    }

    [HttpGet("drafts/{id:guid}")]
    public async Task<ActionResult<PurchaseOrderResponse>> GetDraft(Guid id, CancellationToken cancellationToken)
    {
        try
        {
            return Ok(await service.GetDraftAsync(id, CurrentUserId(), cancellationToken));
        }
        catch (PurchaseOrderNotFoundException)
        {
            return NotFound();
        }
        catch (PurchaseOrderNotDraftException)
        {
            return Conflict(
                new ProblemDetails { Status = 409, Title = "Only Draft purchase orders can be opened as drafts." }
            );
        }
    }

    [HttpGet("drafts/{id:guid}/revisions")]
    public async Task<ActionResult<IReadOnlyList<PurchaseOrderRevisionResponse>>> GetDraftHistory(
        Guid id,
        CancellationToken cancellationToken
    )
    {
        try
        {
            return Ok(await service.GetDraftHistoryAsync(id, CurrentUserId(), cancellationToken));
        }
        catch (PurchaseOrderNotFoundException)
        {
            return NotFound();
        }
    }

    [HttpPut("drafts/{id:guid}")]
    public async Task<ActionResult<PurchaseOrderResponse>> UpdateDraft(
        Guid id,
        [FromBody] DraftPurchaseOrderRequest request,
        [FromQuery] int revision,
        CancellationToken cancellationToken
    )
    {
        if (revision < 1)
            return ValidationErrors(
                new Dictionary<string, string[]> { ["revision"] = ["A positive revision is required."] }
            );
        try
        {
            return Ok(await service.UpdateDraftAsync(id, CurrentUserId(), revision, request, cancellationToken));
        }
        catch (PurchaseOrderValidationException error)
        {
            return ValidationErrors(error.Errors);
        }
        catch (PurchaseOrderNotFoundException)
        {
            return NotFound();
        }
        catch (PurchaseOrderNotDraftException)
        {
            return Conflict(new ProblemDetails { Status = 409, Title = "Only Draft purchase orders can be edited." });
        }
        catch (DbUpdateConcurrencyException error)
        {
            logger.LogWarning(
                "Draft {PurchaseOrderId} update conflicted on entities {EntityTypes}.",
                id,
                string.Join(",", error.Entries.Select(entry => entry.Metadata.ClrType.Name))
            );
            return Conflict(
                new ProblemDetails { Status = 409, Title = "The Draft changed. Reload it before editing." }
            );
        }
        catch (PurchasingReferenceUnavailableException)
        {
            return ReferencesUnavailable();
        }
        catch (PurchaseOrderActorNotFoundException)
        {
            return ActorNotFound();
        }
    }

    private string CurrentUserId() =>
        User.FindFirstValue(ClaimTypes.NameIdentifier)
        ?? throw new InvalidOperationException("Authenticated user ID claim is missing.");

    private ObjectResult ReferencesUnavailable() =>
        Problem(statusCode: 503, title: "Purchasing references are unavailable.");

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
