using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Aurevix.Api.Modules.Warehouse.Kpi;

[ApiController]
[Route("api/warehouse/kpi")]
[Authorize(Roles = "Admin,WarehouseManager,WarehouseStaff")]
public sealed class WarehouseKpiController : ControllerBase
{
    private readonly WarehouseKpiCalculationService _kpiService;

    public WarehouseKpiController(WarehouseKpiCalculationService kpiService)
    {
        _kpiService = kpiService;
    }

    /// <summary>
    /// Returns live computed Warehouse KPI dashboard.
    /// When underlying domain ledger tables are not yet integrated, returns honest missingSources
    /// metadata with null metric values rather than fabricated production numbers.
    /// </summary>
    [HttpGet("dashboard")]
    public ActionResult<KpiDashboardResponseDto> GetDashboard([FromQuery] string warehouseId = "WH_001")
    {
        var response = _kpiService.BuildRealDashboard(warehouseId, liveInputs: null);
        return Ok(response);
    }

    [HttpGet("targets")]
    public ActionResult<IReadOnlyList<KpiDefinitionDto>> GetTargets([FromQuery] string warehouseId = "ALL")
    {
        return Ok(_kpiService.GetDefinitions(warehouseId));
    }

    [HttpPost("targets")]
    [Authorize(Roles = "Admin,WarehouseManager")]
    public ActionResult<KpiDefinitionDto> UpsertTarget([FromBody] KpiUpsertRequest request)
    {
        if (!ModelState.IsValid)
        {
            return ValidationProblem(ModelState);
        }

        var saved = _kpiService.UpsertDefinition(request);
        return Ok(saved);
    }

    [HttpPatch("targets/{id}/status")]
    [Authorize(Roles = "Admin,WarehouseManager")]
    public ActionResult<KpiDefinitionDto> ToggleStatus(string id, [FromBody] KpiToggleRequest request)
    {
        var updated = _kpiService.SetDefinitionActive(id, request.Active);
        if (updated is null)
        {
            return NotFound(new { message = $"KPI definition '{id}' was not found." });
        }

        return Ok(updated);
    }
}
