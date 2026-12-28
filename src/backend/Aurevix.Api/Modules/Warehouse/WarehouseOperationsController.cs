using System.Security.Claims;
using Aurevix.Api.Modules.Warehouse.Contracts;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse;

[ApiController]
[Route("api/warehouse")]
[Authorize(Roles = "WarehouseManager,WarehouseStaff")]
public sealed class WarehouseOperationsController(WarehouseWorkspaceService service) : ControllerBase
{
    [HttpGet("overview")]
    public async Task<ActionResult<WarehouseOverviewDto>> GetOverview(CancellationToken ct) =>
        Ok(await service.GetOverviewAsync(ct, User.IsInRole("WarehouseManager") ? null : CurrentActorName()));

    [HttpGet("zones")]
    public async Task<ActionResult<IReadOnlyList<WarehouseZoneDto>>> GetZones(CancellationToken ct) =>
        Ok(await service.GetZonesAsync(ct));

    [HttpGet("locations")]
    public async Task<ActionResult<IReadOnlyList<WarehouseShelfLocationDto>>> GetLocations(
        [FromQuery] string? zoneCode,
        [FromQuery] string? status,
        [FromQuery] string? search,
        CancellationToken ct) =>
        Ok(await service.GetShelfLocationsAsync(zoneCode, status, search, ct));

    [HttpPost("locations")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<ActionResult<WarehouseShelfLocationDto>> CreateLocation(
        [FromBody] CreateShelfLocationRequest request, CancellationToken ct)
    {
        try
        {
            var created = await service.CreateShelfLocationAsync(request, CurrentActorName(), ct);
            return Created($"/api/warehouse/locations/{created.Id}", created);
        }
        catch (WarehouseValidationException ex)
        {
            ModelState.AddModelError(ex.Field, ex.Message);
            return BadRequest(new ValidationProblemDetails(ModelState));
        }
        catch (WarehouseConflictException ex)
        {
            return Conflict(new ProblemDetails { Status = 409, Title = ex.Message });
        }
    }

    [HttpPost("zones/locations")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<ActionResult<WarehouseOverviewDto>> CreateZoneWithLocations(
        [FromBody] CreateZoneWithLocationsRequest request, CancellationToken ct)
    {
        try
        {
            return Ok(await service.CreateZoneWithLocationsAsync(request, CurrentActorName(), ct));
        }
        catch (WarehouseValidationException ex)
        {
            ModelState.AddModelError(ex.Field, ex.Message);
            return BadRequest(new ValidationProblemDetails(ModelState));
        }
        catch (WarehouseConflictException ex)
        {
            return Conflict(new ProblemDetails { Status = 409, Title = ex.Message });
        }
    }

    [HttpPatch("locations/{id:guid}")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<ActionResult<WarehouseShelfLocationDto>> UpdateLocation(
        Guid id, [FromBody] UpdateShelfLocationRequest request, CancellationToken ct)
    {
        try
        {
            return Ok(await service.UpdateShelfLocationAsync(id, request, CurrentActorName(), ct));
        }
        catch (WarehouseNotFoundException ex)
        {
            return NotFound(new ProblemDetails { Status = 404, Title = ex.Message });
        }
        catch (WarehouseValidationException ex)
        {
            ModelState.AddModelError(ex.Field, ex.Message);
            return BadRequest(new ValidationProblemDetails(ModelState));
        }
        catch (WarehouseConflictException ex)
        {
            return Conflict(new ProblemDetails { Status = 409, Title = ex.Message });
        }
        catch (DbUpdateConcurrencyException)
        {
            return Conflict(new ProblemDetails { Status = 409, Title = "This shelf location changed. Reload and try again." });
        }
    }

    [HttpGet("inventory")]
    public async Task<ActionResult<IReadOnlyList<WarehouseStockItemDto>>> GetInventory(CancellationToken ct) =>
        Ok(await service.GetInventoryAsync(ct));

    [HttpGet("inventory/{sku}/history")]
    public async Task<ActionResult<IReadOnlyList<WarehouseStockEntryDto>>> GetStockHistory(
        string sku, CancellationToken ct)
    {
        try
        {
            return Ok(await service.GetStockHistoryAsync(sku, ct));
        }
        catch (WarehouseNotFoundException ex)
        {
            return NotFound(new ProblemDetails { Status = 404, Title = ex.Message });
        }
    }

    [HttpPatch("inventory/{sku}/reorder-level")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<ActionResult<WarehouseStockItemDto>> UpdateReorderLevel(
        string sku, [FromBody] UpdateReorderLevelRequest request, CancellationToken ct)
    {
        try
        {
            return Ok(await service.UpdateReorderLevelAsync(sku, request, CurrentActorName(), ct));
        }
        catch (WarehouseNotFoundException ex)
        {
            return NotFound(new ProblemDetails { Status = 404, Title = ex.Message });
        }
        catch (WarehouseConflictException ex)
        {
            return Conflict(new ProblemDetails { Status = 409, Title = ex.Message });
        }
        catch (DbUpdateConcurrencyException)
        {
            return Conflict(new ProblemDetails { Status = 409, Title = "Stock record changed in another session. Reload and retry." });
        }
    }

    [HttpPost("inventory/scan-add")]
    public async Task<ActionResult<WarehouseStockItemDto>> AddScannedProduct(
        [FromBody] CreateScannedStockItemRequest request, CancellationToken ct)
    {
        try
        {
            var created = await service.AddScannedProductAsync(request, CurrentActorName(), ct);
            return Created($"/api/warehouse/inventory/{Uri.EscapeDataString(created.Sku)}", created);
        }
        catch (WarehouseValidationException ex)
        {
            ModelState.AddModelError(ex.Field, ex.Message);
            return BadRequest(new ValidationProblemDetails(ModelState));
        }
        catch (WarehouseConflictException ex)
        {
            return Conflict(new ProblemDetails { Status = 409, Title = ex.Message });
        }
    }

    [HttpPatch("inventory/{sku}/stock")]
    public async Task<ActionResult<WarehouseStockItemDto>> UpdateStock(
        string sku, [FromBody] UpdateWarehouseStockRequest request, CancellationToken ct)
    {
        try
        {
            return Ok(await service.UpdateStockAsync(sku, request, CurrentActorName(), ct,
                staffOperation: !User.IsInRole("WarehouseManager")));
        }
        catch (WarehouseNotFoundException ex)
        {
            return NotFound(new ProblemDetails { Status = 404, Title = ex.Message });
        }
        catch (WarehouseValidationException ex)
        {
            ModelState.AddModelError(ex.Field, ex.Message);
            return BadRequest(new ValidationProblemDetails(ModelState));
        }
        catch (WarehouseConflictException ex)
        {
            return Conflict(new ProblemDetails { Status = 409, Title = ex.Message });
        }
        catch (DbUpdateConcurrencyException)
        {
            return Conflict(new ProblemDetails { Status = 409, Title = "Stock record changed in another session. Reload and retry." });
        }
    }

    [HttpPost("zones/initialize")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<ActionResult<IReadOnlyList<WarehouseZoneDto>>> InitializeZones(CancellationToken ct) =>
        Ok(await service.InitializeStandardZonesAsync(CurrentActorName(), ct));

    [HttpPost("locations/initialize-catalog")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<ActionResult<WarehouseOverviewDto>> InitializeLocationCatalog(CancellationToken ct) =>
        Ok(await service.InitializeZoneCatalogAsync(CurrentActorName(), ct));

    [HttpPost("bootstrap-baseline")]
    [Authorize(Roles = "WarehouseManager")]
    public async Task<IActionResult> BootstrapBaseline(
        [FromServices] WarehouseWorkflowService workflow, CancellationToken ct)
    {
        if (!service.CanBootstrapLocally()) return Forbid();
        await service.EnsureBaselineSeededAsync(ct);
        await workflow.EnsureFulfillmentSamplesAsync(CurrentActorName(), "WarehouseManager", ct);
        return NoContent();
    }

    private string CurrentActorName() =>
        User.FindFirstValue(ClaimTypes.Name)
        ?? User.FindFirstValue(ClaimTypes.NameIdentifier)
        ?? throw new WarehouseNotFoundException("Account unavailable.");
}
