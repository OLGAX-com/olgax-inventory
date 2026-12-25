using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;

namespace Aurevix.Api.Modules.Admin.MasterData;

/// <summary>Categories, brands and units. The {kind} part of the address chooses the list.</summary>
[ApiController]
[Route("api/admin/references/{kind}")]
[Authorize(Policy = AuthenticationPolicies.AdminAccess)]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[MasterDataConflictFilter]
public sealed class AdminReferencesController(
    ApplicationDbContext database,
    AuditEventWriter audit,
    AuthenticationSessionService sessions
) : ControllerBase
{
    private const string Categories = "categories";
    private const string Brands = "brands";
    private const string Units = "units";

    private const string AuditedFields = "name,code,description,status";
    private const string ChangedMessage = "This reference changed in another request. Reload and try again.";
    private const string DuplicateMessage = "A reference with this name or code already exists.";
    private const string InUseMessage = "This reference is used by products and cannot be deactivated.";

    [HttpGet]
    public async Task<IActionResult> GetAll(string kind, CancellationToken ct)
    {
        if (Rows(kind) is not { } rows)
            return NotFound();
        return Ok((await rows.AsNoTracking().ToListAsync(ct)).Select(ReferenceResponse.From));
    }

    [HttpGet("{id:guid}")]
    public async Task<IActionResult> Get(string kind, Guid id, CancellationToken ct)
    {
        var row = await FindAsync(kind, id, ct);
        return row is null ? NotFound() : Ok(ReferenceResponse.From(row));
    }

    [HttpPost]
    [EnableRateLimiting(AuthenticationPolicies.AdminMasterDataWriteRateLimit)]
    public async Task<IActionResult> Create(string kind, ReferenceRequest request, CancellationToken ct)
    {
        if (Rows(kind) is not { } rows)
            return NotFound();
        var error = ReferenceValidator.FindError(request, isUnit: kind == Units);
        if (error is not null)
            return BadRequest(new { message = error });
        if (await IsDuplicateAsync(rows, request, null, ct))
            return Conflict(new { message = DuplicateMessage });

        await using var transaction = await database.Database.BeginTransactionAsync(ct);
        ICatalogReference row = kind switch
        {
            Categories => new Category(),
            Brands => new Brand(),
            _ => new Unit(),
        };
        row.Id = Guid.NewGuid();
        CopyFields(request, row);
        database.Add(row);
        await database.SaveChangesAsync(ct);
        return await CommitAsync(transaction, AuditCode.ReferenceCreated, kind, row.Id, AuditedFields, ct)
            ? Created($"/api/admin/references/{kind}/{row.Id}", ReferenceResponse.From(row))
            : AuditFailed();
    }

    [HttpPut("{id:guid}")]
    [EnableRateLimiting(AuthenticationPolicies.AdminMasterDataWriteRateLimit)]
    public async Task<IActionResult> Update(string kind, Guid id, ReferenceRequest request, CancellationToken ct)
    {
        var row = await FindAsync(kind, id, ct);
        if (row is null)
            return NotFound();
        if (row.Version != request.Version)
            return Conflict(new { message = ChangedMessage });
        var error = ReferenceValidator.FindError(request, isUnit: kind == Units);
        if (error is not null)
            return BadRequest(new { message = error });
        if (await IsDuplicateAsync(Rows(kind)!, request, id, ct))
            return Conflict(new { message = DuplicateMessage });

        var usedByProducts = await IsUsedByProductsAsync(kind, id, ct);
        if (request.Status == MasterDataStatus.Inactive && usedByProducts)
            return Conflict(new { message = InUseMessage });
        if (row is Unit unit && unit.MeasurementType != request.MeasurementType && usedByProducts)
            return Conflict(new { message = "The measurement type cannot change while products use this unit." });

        await using var transaction = await database.Database.BeginTransactionAsync(ct);
        CopyFields(request, row);
        row.Version++;
        await database.SaveChangesAsync(ct);
        return await CommitAsync(transaction, AuditCode.ReferenceUpdated, kind, id, AuditedFields, ct)
            ? Ok(ReferenceResponse.From(row))
            : AuditFailed();
    }

    [HttpPatch("{id:guid}/status")]
    [EnableRateLimiting(AuthenticationPolicies.AdminMasterDataWriteRateLimit)]
    public async Task<IActionResult> SetStatus(string kind, Guid id, StatusRequest request, CancellationToken ct)
    {
        var row = await FindAsync(kind, id, ct);
        if (row is null)
            return NotFound();
        if (row.Version != request.Version)
            return Conflict(new { message = ChangedMessage });
        if (request.Status is not (MasterDataStatus.Active or MasterDataStatus.Inactive))
            return BadRequest(new { message = "Choose Active or Inactive." });
        if (request.Status == MasterDataStatus.Inactive && await IsUsedByProductsAsync(kind, id, ct))
            return Conflict(new { message = InUseMessage });

        await using var transaction = await database.Database.BeginTransactionAsync(ct);
        row.Status = request.Status;
        row.Version++;
        await database.SaveChangesAsync(ct);
        return await CommitAsync(transaction, AuditCode.ReferenceStatusChanged, kind, id, "status", ct)
            ? NoContent()
            : AuditFailed();
    }

    /// <summary>The table for this kind, or null for an unknown kind.</summary>
    private IQueryable<ICatalogReference>? Rows(string kind) =>
        kind switch
        {
            Categories => database.Categories,
            Brands => database.Brands,
            Units => database.Units,
            _ => null,
        };

    private async Task<ICatalogReference?> FindAsync(string kind, Guid id, CancellationToken ct) =>
        Rows(kind) is { } rows ? await rows.SingleOrDefaultAsync(row => row.Id == id, ct) : null;

    private static Task<bool> IsDuplicateAsync(
        IQueryable<ICatalogReference> rows,
        ReferenceRequest request,
        Guid? exceptId,
        CancellationToken ct
    )
    {
        var name = MasterDataText.Normalize(request.Name);
        var code = MasterDataText.Normalize(request.Code);
        return rows.AnyAsync(
            row => row.Id != exceptId && (row.NormalizedName == name || row.NormalizedCode == code),
            ct
        );
    }

    private Task<bool> IsUsedByProductsAsync(string kind, Guid id, CancellationToken ct) =>
        kind switch
        {
            Categories => database.Products.AnyAsync(x => x.CategoryId == id, ct),
            Brands => database.Products.AnyAsync(x => x.BrandId == id, ct),
            _ => database.Products.AnyAsync(x => x.BaseUnitId == id, ct),
        };

    private static void CopyFields(ReferenceRequest request, ICatalogReference row)
    {
        row.Name = MasterDataText.Clean(request.Name);
        row.NormalizedName = MasterDataText.Normalize(request.Name);
        row.Code = request.Code.Trim();
        row.NormalizedCode = MasterDataText.Normalize(request.Code);
        row.Description = MasterDataText.Clean(request.Description);
        row.Status = request.Status;
        if (row is Unit unit)
        {
            unit.MeasurementType = request.MeasurementType!;
            unit.Conversion = MasterDataText.Clean(request.Conversion);
        }
    }

    private Task<bool> CommitAsync(
        IDbContextTransaction transaction,
        AuditCode code,
        string kind,
        Guid id,
        string changedFields,
        CancellationToken ct
    ) =>
        audit.CommitAsync(
            transaction,
            // The audit log keeps the kind without its last letter, for example "brand".
            audit.CreateBusiness(code, "catalog", sessions.CurrentUser, kind[..^1], id.ToString("D"), changedFields),
            ct
        );

    private ObjectResult AuditFailed() =>
        StatusCode(503, new { message = "Unable to save the reference and its audit event." });
}
