using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Aurevix.Api.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Purchasing.Opportunities;

[
    ApiController,
    Authorize(Roles = SystemRoles.PurchasingManager),
    ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)
]
[Route("api/purchasing/low-stock-opportunities")]
public sealed class PurchasingLowStockOpportunitiesController(PurchasingLowStockOpportunityService opportunities)
    : ControllerBase
{
    private string Actor => User.FindFirstValue(ClaimTypes.NameIdentifier)!;

    [HttpGet]
    public Task<LowStockOpportunityView[]> List(CancellationToken ct) =>
        opportunities.ForPurchasingManagerAsync(Actor, ct);

    [HttpGet("eligible-suppliers")]
    public async Task<IActionResult> EligibleSuppliers([FromQuery] Guid productSkuId, CancellationToken ct)
    {
        if (productSkuId == Guid.Empty)
            return BadRequest(new { message = "Select a canonical product SKU." });
        return Ok(await opportunities.EligibleSuppliersAsync(productSkuId, ct));
    }

    [HttpPost]
    public async Task<IActionResult> Share(ShareLowStockOpportunityRequest request, CancellationToken ct)
    {
        if (
            request.RequiredQuantity <= 0
            || request.ProductSkuId == Guid.Empty
            || string.IsNullOrWhiteSpace(request.SupplierId)
        )
            return BadRequest(
                new
                {
                    message = "Select a low-stock product, an eligible Supplier, and a positive buyer-confirmed quantity.",
                }
            );
        try
        {
            var result = await opportunities.ShareAsync(
                Actor,
                new ShareLowStockOpportunityInput(request.ProductSkuId, request.SupplierId, request.RequiredQuantity),
                ct
            );
            return result is null
                ? BadRequest(
                    new
                    {
                        message = "The product must remain low-stock, active, and linked to an active offer from the selected Supplier.",
                    }
                )
                : CreatedAtAction(nameof(List), new { id = result.Id }, result);
        }
        catch (LowStockOpportunityDuplicateException)
        {
            return Conflict(
                new { message = "An active opportunity for this SKU is already shared with that Supplier." }
            );
        }
        catch (DbUpdateException)
        {
            return Conflict(
                new { message = "The opportunity changed while it was being shared. Refresh P02 and try again." }
            );
        }
    }

    [HttpPost("{id:guid}/withdraw")]
    public async Task<IActionResult> Withdraw(Guid id, CancellationToken ct)
    {
        try
        {
            return await opportunities.WithdrawAsync(Actor, id, ct) ? NoContent() : NotFound();
        }
        catch (DbUpdateConcurrencyException)
        {
            return Conflict(new { message = "The opportunity changed. Refresh P02 before retrying." });
        }
    }
}

public sealed record ShareLowStockOpportunityRequest(
    Guid ProductSkuId,
    string SupplierId,
    [Range(1, int.MaxValue)] int RequiredQuantity
);
