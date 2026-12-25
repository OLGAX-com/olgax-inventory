using System.ComponentModel.DataAnnotations;
using Aurevix.Api.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Aurevix.Api.Controllers;

[ApiController]
[Route("api/admin/audit-events")]
[Authorize(Policy = AuthenticationPolicies.AdminAccess)]
[EnableRateLimiting(AuthenticationPolicies.AuditReadRateLimit)]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class AdminAuditController(AuditEventQuery events) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<AuditPage>> List(
        [FromQuery] AuditListRequest request,
        CancellationToken cancellationToken
    )
    {
        if (
            !AuditEventQuery.SupportedPeriod(request.Period)
            || !AuditEventQuery.SupportedCategory(request.Category)
            || request.Search?.Any(char.IsControl) == true
        )
            return BadRequest(new { message = "Unsupported audit filters." });

        return Ok(
            await events.ListAsync(
                request.Period,
                request.Category,
                request.Search,
                request.Page,
                request.PageSize,
                request.AsOfUtc,
                cancellationToken
            )
        );
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<AuditEventDetails>> Get(Guid id, CancellationToken cancellationToken)
    {
        var item = await events.FindAsync(id, cancellationToken);
        return item is null ? NotFound() : Ok(item);
    }
}

public sealed class AuditListRequest
{
    public string Period { get; set; } = "7";
    public string? Category { get; set; }

    [StringLength(200)]
    public string? Search { get; set; }

    [Range(1, 1000)]
    public int Page { get; set; } = 1;

    [Range(1, 50)]
    public int PageSize { get; set; } = 5;
    public DateTimeOffset? AsOfUtc { get; set; }
}
