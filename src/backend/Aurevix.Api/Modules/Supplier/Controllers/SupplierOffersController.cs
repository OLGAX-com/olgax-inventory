using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Aurevix.Api.Modules.Supplier.Controllers;

[ApiController, Authorize(Roles = "Supplier"), ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[Route("api/supplier/offers")]
public sealed class SupplierOffersController(SupplierOfferService offers) : ControllerBase
{
    private string Actor => User.FindFirstValue(ClaimTypes.NameIdentifier)!;

    [HttpGet("products")]
    public async Task<ActionResult<IReadOnlyList<SupplierOfferProductResponse>>> Products(CancellationToken ct) =>
        Ok(await offers.ProductsAsync(ct));

    [HttpGet]
    public async Task<ActionResult<SupplierOfferPage>> List(
        [FromQuery] string? search,
        [FromQuery] string? status,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 25,
        CancellationToken ct = default
    ) => Ok(await offers.SupplierListAsync(Actor, search, status, page, pageSize, ct));

    [HttpPost]
    public async Task<IActionResult> Create(SupplierOfferInput input, CancellationToken ct)
    {
        if (!ValidInput(input.UnitPrice, input.AvailableQuantity, input.ValidUntilUtc, out var message))
            return BadRequest(new { message });
        try
        {
            var created = await offers.CreateAsync(Actor, input, ct);
            return created is null
                ? BadRequest(
                    new
                    {
                        message = "Select an active product and unit, then check the price, availability and expiry.",
                    }
                )
                : Created("/api/supplier/offers", created);
        }
        catch (SupplierOfferDuplicateException)
        {
            return Conflict(
                new { message = "You already have an offer for this product SKU. Edit the existing offer." }
            );
        }
        catch (DbUpdateException error) when (UniqueViolation(error))
        {
            return Conflict(
                new { message = "You already have an offer for this product SKU. Edit the existing offer." }
            );
        }
    }

    [HttpPut("{id:guid}")]
    public async Task<IActionResult> Update(Guid id, SupplierOfferUpdateInput input, CancellationToken ct)
    {
        if (!ValidInput(input.UnitPrice, input.AvailableQuantity, input.ValidUntilUtc, out var message))
            return BadRequest(new { message });
        try
        {
            var updated = await offers.UpdateAsync(Actor, id, input, ct);
            return updated is null
                ? BadRequest(
                    new
                    {
                        message = "Select an active product and unit, then check the price, availability and expiry.",
                    }
                )
                : Ok(updated);
        }
        catch (SupplierOfferNotFoundException)
        {
            return NotFound();
        }
        catch (SupplierOfferStaleException)
        {
            return Conflict(new { message = "This offer changed or is no longer active. Reload and try again." });
        }
        catch (SupplierOfferDuplicateException)
        {
            return Conflict(new { message = "You already have an offer for this product SKU." });
        }
        catch (DbUpdateConcurrencyException)
        {
            return Conflict(new { message = "This offer changed in another request. Reload and try again." });
        }
        catch (DbUpdateException error) when (UniqueViolation(error))
        {
            return Conflict(new { message = "You already have an offer for this product SKU." });
        }
    }

    [HttpPost("{id:guid}/withdraw")]
    public async Task<IActionResult> Withdraw(Guid id, SupplierOfferWithdrawInput input, CancellationToken ct)
    {
        try
        {
            return Ok(await offers.WithdrawAsync(Actor, id, input.Version, ct));
        }
        catch (SupplierOfferNotFoundException)
        {
            return NotFound();
        }
        catch (SupplierOfferStaleException)
        {
            return Conflict(new { message = "This offer changed or is no longer active. Reload and try again." });
        }
        catch (DbUpdateConcurrencyException)
        {
            return Conflict(new { message = "This offer changed in another request. Reload and try again." });
        }
    }

    [HttpGet("{id:guid}/history")]
    public async Task<IActionResult> History(Guid id, CancellationToken ct)
    {
        try
        {
            return Ok(await offers.HistoryAsync(id, Actor, ct));
        }
        catch (SupplierOfferNotFoundException)
        {
            return NotFound();
        }
    }

    private bool ValidInput(decimal price, decimal? available, DateTimeOffset? validUntil, out string message)
    {
        if (price <= 0 || price >= 1000000000000m || decimal.Round(price, 2) != price)
            message = "Unit price must be positive LKR with no more than two decimal places.";
        else if (
            available.HasValue
            && (
                available.Value < 0
                || available.Value >= 10000000000000m
                || decimal.Round(available.Value, 3) != available.Value
            )
        )
            message = "Availability must be nonnegative and use no more than three decimal places.";
        else if (
            validUntil.HasValue
            && (validUntil.Value.Offset != TimeSpan.Zero || validUntil.Value <= DateTimeOffset.UtcNow)
        )
            message = "Expiry must be a future UTC timestamp.";
        else
        {
            message = "";
            return true;
        }
        return false;
    }

    private static bool UniqueViolation(DbUpdateException error) =>
        error.InnerException is PostgresException { SqlState: "23505" };
}

[
    ApiController,
    Authorize(Roles = "PurchasingManager"),
    ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)
]
[Route("api/purchasing/supplier-offers")]
public sealed class PurchasingSupplierOffersController(SupplierOfferService offers) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<SupplierOfferPage>> List(
        [FromQuery] Guid? productSkuId,
        [FromQuery] string? supplierId,
        [FromQuery] string? search,
        [FromQuery] bool availableOnly = false,
        [FromQuery] decimal? minPrice = null,
        [FromQuery] decimal? maxPrice = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 25,
        CancellationToken ct = default
    )
    {
        if (minPrice < 0 || maxPrice < 0 || minPrice.HasValue && maxPrice.HasValue && minPrice > maxPrice)
            return BadRequest(new { message = "Check the minimum and maximum price filters." });
        return Ok(
            await offers.PurchasingListAsync(
                productSkuId,
                supplierId,
                search,
                availableOnly,
                minPrice,
                maxPrice,
                page,
                pageSize,
                ct
            )
        );
    }

    [HttpGet("{id:guid}/history")]
    public async Task<IActionResult> History(Guid id, CancellationToken ct)
    {
        try
        {
            return Ok(await offers.HistoryAsync(id, null, ct));
        }
        catch (SupplierOfferNotFoundException)
        {
            return NotFound();
        }
    }
}
