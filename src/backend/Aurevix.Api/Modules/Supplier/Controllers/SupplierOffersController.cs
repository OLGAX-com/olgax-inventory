using System.Security.Claims;
using Aurevix.Api.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Aurevix.Api.Modules.Supplier.Controllers;

[
    ApiController,
    SupplierOfferErrors,
    Authorize(Roles = SystemRoles.Supplier),
    ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)
]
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
        if (FindProblem(input.UnitPrice, input.AvailableQuantity, input.ValidUntilUtc) is string message)
            return BadRequest(new { message });
        var created = await offers.CreateAsync(Actor, input, ct);
        return created is null
            ? BadRequest(
                new { message = "Select an active product and unit, then check the price, availability and expiry." }
            )
            : Created("/api/supplier/offers", created);
    }

    [HttpPut("{id:guid}")]
    public async Task<IActionResult> Update(Guid id, SupplierOfferUpdateInput input, CancellationToken ct)
    {
        if (FindProblem(input.UnitPrice, input.AvailableQuantity, input.ValidUntilUtc) is string message)
            return BadRequest(new { message });
        var updated = await offers.UpdateAsync(Actor, id, input, ct);
        return updated is null
            ? BadRequest(
                new { message = "Select an active product and unit, then check the price, availability and expiry." }
            )
            : Ok(updated);
    }

    [HttpPost("{id:guid}/withdraw")]
    public async Task<IActionResult> Withdraw(Guid id, SupplierOfferWithdrawInput input, CancellationToken ct)
    {
        return Ok(await offers.WithdrawAsync(Actor, id, input.Version, ct));
    }

    [HttpGet("{id:guid}/history")]
    public async Task<IActionResult> History(Guid id, CancellationToken ct)
    {
        return Ok(await offers.HistoryAsync(id, Actor, ct));
    }

    private string? FindProblem(decimal price, decimal? available, DateTimeOffset? validUntil) =>
        SupplierOfferRules.FindProblem(price, available, validUntil, offers.Now);
}

[
    ApiController,
    SupplierOfferErrors,
    Authorize(Roles = SystemRoles.PurchasingManager),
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
        return Ok(await offers.HistoryAsync(id, null, ct));
    }
}
