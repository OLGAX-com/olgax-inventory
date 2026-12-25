using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Admin.MasterData;

[ApiController]
[Route("api/admin/locations")]
[Authorize(Policy = AuthenticationPolicies.AdminAccess)]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[MasterDataConflictFilter]
public sealed class AdminLocationsController(
    ApplicationDbContext database,
    LocationValidator validator,
    AuditEventWriter audit,
    AuthenticationSessionService sessions
) : ControllerBase
{
    private const string AuditedFields = "name,code,type,status,parent,address,description";
    private const string CodeInUseMessage = "This location code is already in use.";

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<LocationResponse>>> GetAll(CancellationToken ct)
    {
        var locations = await database
            .Locations.AsNoTracking()
            .OrderBy(x => x.Type)
            .ThenBy(x => x.Name)
            .ToListAsync(ct);
        return Ok(locations.Select(LocationResponse.From));
    }

    [HttpGet("{id:guid}")]
    public async Task<IActionResult> Get(Guid id, CancellationToken ct)
    {
        var item = await database.Locations.AsNoTracking().SingleOrDefaultAsync(x => x.Id == id, ct);
        return item is null ? NotFound() : Ok(LocationResponse.From(item));
    }

    [HttpPost]
    [EnableRateLimiting(AuthenticationPolicies.AdminMasterDataWriteRateLimit)]
    public async Task<IActionResult> Create(LocationRequest request, CancellationToken ct)
    {
        var error = await validator.FindErrorAsync(request, null, ct);
        if (error is not null)
            return BadRequest(new { message = error });

        await using var transaction = await database.Database.BeginTransactionAsync(ct);
        var code = string.IsNullOrWhiteSpace(request.Code)
            ? await NextFreeCodeAsync(request.Type, ct)
            : request.Code.Trim();
        if (await IsCodeInUseAsync(code, null, ct))
            return Conflict(new { message = CodeInUseMessage });

        var item = new Location { Id = Guid.NewGuid(), Version = 1 };
        CopyFields(request, code, item);
        item.Description = MasterDataText.Clean(request.Description);
        database.Locations.Add(item);
        await database.SaveChangesAsync(ct);
        return await CommitAsync(transaction, AuditCode.LocationCreated, item.Id, ct)
            ? Created($"/api/admin/locations/{item.Id}", LocationResponse.From(item))
            : AuditFailed();
    }

    [HttpPut("{id:guid}")]
    [EnableRateLimiting(AuthenticationPolicies.AdminMasterDataWriteRateLimit)]
    public async Task<IActionResult> Update(Guid id, LocationRequest request, CancellationToken ct)
    {
        var item = await database.Locations.SingleOrDefaultAsync(x => x.Id == id, ct);
        if (item is null)
            return NotFound();
        if (request.Version != item.Version)
            return Conflict(new { message = "This location changed in another request. Reload and try again." });
        var error = await validator.FindErrorAsync(request, id, ct);
        if (error is not null)
            return BadRequest(new { message = error });
        if (item.Status == MasterDataStatus.Active && request.Status != MasterDataStatus.Active)
            return Conflict(new { message = "Active locations cannot be deactivated through edit." });
        if (await IsCodeInUseAsync(request.Code!, id, ct))
            return Conflict(new { message = CodeInUseMessage });

        await using var transaction = await database.Database.BeginTransactionAsync(ct);
        CopyFields(request, request.Code!.Trim(), item);
        // A form without a description field must not clear the saved description.
        if (request.Description is not null)
            item.Description = MasterDataText.Clean(request.Description);
        item.Version++;
        await database.SaveChangesAsync(ct);
        return await CommitAsync(transaction, AuditCode.LocationUpdated, id, ct)
            ? Ok(LocationResponse.From(item))
            : AuditFailed();
    }

    [HttpPost("{id:guid}/deactivation-review")]
    [EnableRateLimiting(AuthenticationPolicies.AdminMasterDataWriteRateLimit)]
    public async Task<IActionResult> ReviewDeactivation(Guid id, CancellationToken ct)
    {
        if (!await database.Locations.AnyAsync(x => x.Id == id, ct))
            return NotFound();
        return Ok(
            new
            {
                locationId = id,
                checks = new[] { "Active stock", "Open requests", "Assigned staff" }.Select(label => new
                {
                    label,
                    state = "Unavailable",
                }),
                message = "Dependency services and a deactivation policy are not available. No status was changed.",
            }
        );
    }

    private static void CopyFields(LocationRequest request, string code, Location item)
    {
        item.Name = MasterDataText.Clean(request.Name);
        item.NormalizedName = MasterDataText.Normalize(request.Name);
        item.Code = code;
        item.NormalizedCode = MasterDataText.Normalize(code);
        item.Type = request.Type;
        item.Status = request.Status;
        item.ParentLocationId = request.ParentId;
        item.Address = MasterDataText.Clean(request.Address);
    }

    private Task<bool> IsCodeInUseAsync(string code, Guid? exceptId, CancellationToken ct)
    {
        var normalized = MasterDataText.Normalize(code);
        return database.Locations.AnyAsync(x => x.Id != exceptId && x.NormalizedCode == normalized, ct);
    }

    /// <summary>Takes the next code of this type, for example BR-004, and skips codes typed by hand.</summary>
    private async Task<string> NextFreeCodeAsync(string type, CancellationToken ct)
    {
        var counter = await database.LocationCodeCounters.SingleOrDefaultAsync(x => x.Type == type, ct);
        if (counter is null)
        {
            counter = new LocationCodeCounter { Type = type, NextValue = 1 };
            database.Add(counter);
        }

        string code;
        do code = $"{LocationTypes.CodePrefix(type)}-{counter.NextValue++:000}";
        while (await IsCodeInUseAsync(code, null, ct));
        counter.Version++;
        return code;
    }

    private Task<bool> CommitAsync(
        Microsoft.EntityFrameworkCore.Storage.IDbContextTransaction transaction,
        AuditCode code,
        Guid id,
        CancellationToken ct
    ) =>
        audit.CommitAsync(
            transaction,
            audit.CreateBusiness(code, "locations", sessions.CurrentUser, "Location", id.ToString("D"), AuditedFields),
            ct
        );

    private ObjectResult AuditFailed() =>
        StatusCode(503, new { message = "Unable to save the location and its audit event." });
}
