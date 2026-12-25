using System.Globalization;
using Aurevix.Api.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Aurevix.Api.Modules.Warehouse.Kpi;

[ApiController]
[Route("api/warehouse/kpi")]
[Authorize(Roles = SystemRoles.Admin + "," + SystemRoles.WarehouseUsers)]
public sealed class WarehouseKpiController(
    WarehouseKpiCalculationService kpiService,
    WarehouseLiveKpiService liveKpiService
) : ControllerBase
{
    /// <summary>
    /// Returns live computed Warehouse KPI dashboard from PostgreSQL warehouse tables.
    /// </summary>
    [HttpGet("dashboard")]
    public async Task<ActionResult<KpiDashboardResponseDto>> GetDashboard(
        [FromQuery] string warehouseId = WarehouseCodes.Central,
        [FromQuery] string? preset = null,
        [FromQuery] string? from = null,
        [FromQuery] string? to = null,
        CancellationToken ct = default
    )
    {
        if (warehouseId != WarehouseCodes.Central)
            return BadRequest(new { message = "Unknown warehouse." });

        DateOnly? fromDate = null;
        DateOnly? toDate = null;
        if (!string.IsNullOrWhiteSpace(from))
        {
            if (!DateOnly.TryParse(from.Trim(), CultureInfo.InvariantCulture, DateTimeStyles.None, out var parsedFrom))
                return BadRequest(new { message = "Invalid 'from' date. Expected YYYY-MM-DD." });
            fromDate = parsedFrom;
        }
        if (!string.IsNullOrWhiteSpace(to))
        {
            if (!DateOnly.TryParse(to.Trim(), CultureInfo.InvariantCulture, DateTimeStyles.None, out var parsedTo))
                return BadRequest(new { message = "Invalid 'to' date. Expected YYYY-MM-DD." });
            toDate = parsedTo;
        }
        if (fromDate.HasValue && toDate.HasValue && fromDate.Value > toDate.Value)
            return BadRequest(new { message = "'from' date cannot be after 'to' date." });

        var response = await liveKpiService.BuildLiveDashboardAsync(warehouseId, ct, preset, fromDate, toDate);
        return Ok(response);
    }

    [HttpGet("targets")]
    public ActionResult<IReadOnlyList<KpiDefinitionDto>> GetTargets([FromQuery] string warehouseId = "ALL")
    {
        return Ok(kpiService.GetDefinitions(warehouseId));
    }

    [HttpPost("targets")]
    [Authorize(Roles = SystemRoles.Admin + "," + SystemRoles.WarehouseManager)]
    public ActionResult<KpiDefinitionDto> UpsertTarget([FromBody] KpiUpsertRequest request)
    {
        if (!ModelState.IsValid)
        {
            return ValidationProblem(ModelState);
        }

        var saved = kpiService.UpsertDefinition(request);
        return Ok(saved);
    }

    [HttpPatch("targets/{id}/status")]
    [Authorize(Roles = SystemRoles.Admin + "," + SystemRoles.WarehouseManager)]
    public ActionResult<KpiDefinitionDto> ToggleStatus(string id, [FromBody] KpiToggleRequest request)
    {
        var updated = kpiService.SetDefinitionActive(id, request.Active);
        if (updated is null)
        {
            return NotFound(new { message = $"KPI definition '{id}' was not found." });
        }

        return Ok(updated);
    }
}
