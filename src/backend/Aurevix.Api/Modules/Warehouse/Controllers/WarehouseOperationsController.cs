using System.Security.Claims;
using Aurevix.Api.Auth;
using Aurevix.Api.Modules.Warehouse.Contracts;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse;

[ApiController]
[WarehouseErrors]
[Route("api/warehouse")]
[Authorize(Roles = SystemRoles.WarehouseUsers)]
public sealed class WarehouseOperationsController(WarehouseWorkspaceService service) : ControllerBase
{
    [HttpGet("overview")]
    public async Task<ActionResult<WarehouseOverviewDto>> GetOverview(CancellationToken ct) =>
        Ok(await service.GetOverviewAsync(ct, User.IsInRole(SystemRoles.WarehouseManager) ? null : CurrentActorName()));

    [HttpGet("zones")]
    public async Task<ActionResult<IReadOnlyList<WarehouseZoneDto>>> GetZones(CancellationToken ct) =>
        Ok(await service.GetZonesAsync(ct));

    [HttpGet("locations")]
    public async Task<ActionResult<IReadOnlyList<WarehouseShelfLocationDto>>> GetLocations(
        [FromQuery] string? zoneCode,
        [FromQuery] string? status,
        [FromQuery] string? search,
        CancellationToken ct
    ) => Ok(await service.GetShelfLocationsAsync(zoneCode, status, search, ct));

    [HttpPost("locations")]
    [Authorize(Roles = SystemRoles.WarehouseManager)]
    public async Task<ActionResult<WarehouseShelfLocationDto>> CreateLocation(
        [FromBody] CreateShelfLocationRequest request,
        CancellationToken ct
    )
    {
        var created = await service.CreateShelfLocationAsync(request, CurrentActorName(), ct);
        return Created($"/api/warehouse/locations/{created.Id}", created);
    }

    [HttpPatch("locations/{id:guid}")]
    [Authorize(Roles = SystemRoles.WarehouseManager)]
    public async Task<ActionResult<WarehouseShelfLocationDto>> UpdateLocation(
        Guid id,
        [FromBody] UpdateShelfLocationRequest request,
        CancellationToken ct
    )
    {
        return Ok(await service.UpdateShelfLocationAsync(id, request, CurrentActorName(), ct));
    }

    [HttpGet("inventory")]
    public async Task<ActionResult<IReadOnlyList<WarehouseStockItemDto>>> GetInventory(CancellationToken ct) =>
        Ok(await service.GetInventoryAsync(ct));

    [HttpPost("inventory/scan-add")]
    public async Task<ActionResult<WarehouseStockItemDto>> AddScannedProduct(
        [FromBody] CreateScannedStockItemRequest request,
        CancellationToken ct
    )
    {
        var created = await service.AddScannedProductAsync(request, CurrentActorName(), ct);
        return Created($"/api/warehouse/inventory/{Uri.EscapeDataString(created.Sku)}", created);
    }

    [HttpPatch("inventory/{sku}/stock")]
    public async Task<ActionResult<WarehouseStockItemDto>> UpdateStock(
        string sku,
        [FromBody] UpdateWarehouseStockRequest request,
        CancellationToken ct
    )
    {
        return Ok(
            await service.UpdateStockAsync(
                sku,
                request,
                CurrentActorName(),
                ct,
                staffOperation: !User.IsInRole(SystemRoles.WarehouseManager)
            )
        );
    }

    [HttpPost("zones/initialize")]
    [Authorize(Roles = SystemRoles.WarehouseManager)]
    public async Task<ActionResult<IReadOnlyList<WarehouseZoneDto>>> InitializeZones(CancellationToken ct) =>
        Ok(await service.InitializeStandardZonesAsync(CurrentActorName(), ct));

    [HttpPost("locations/initialize-catalog")]
    [Authorize(Roles = SystemRoles.WarehouseManager)]
    public async Task<ActionResult<WarehouseOverviewDto>> InitializeLocationCatalog(CancellationToken ct) =>
        Ok(await service.InitializeZoneCatalogAsync(CurrentActorName(), ct));

    [HttpPost("bootstrap-baseline")]
    [Authorize(Roles = SystemRoles.WarehouseManager)]
    public async Task<IActionResult> BootstrapBaseline(CancellationToken ct)
    {
        if (!service.CanBootstrapLocally())
            return Forbid();
        await service.EnsureBaselineSeededAsync(ct);
        return NoContent();
    }

    private string CurrentActorName() =>
        User.FindFirstValue(ClaimTypes.Name)
        ?? User.FindFirstValue(ClaimTypes.NameIdentifier)
        ?? throw new WarehouseNotFoundException("Account unavailable.");
}
