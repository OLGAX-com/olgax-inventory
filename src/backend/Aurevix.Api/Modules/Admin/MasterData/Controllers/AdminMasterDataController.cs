using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using System.Text.Json.Serialization;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Admin.MasterData;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Controllers;

[ApiController]
[Route("api/admin")]
[Authorize(Policy = AuthenticationPolicies.AdminAccess)]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[MasterDataConflictFilter]
public sealed class AdminMasterDataController(
    ApplicationDbContext database,
    AuditEventWriter audit,
    AuthenticationSessionService sessions
) : ControllerBase
{
    [HttpGet("locations")]
    public async Task<ActionResult<IReadOnlyList<LocationResponse>>> GetLocations(CancellationToken ct) =>
        Ok(
            await database
                .Locations.AsNoTracking()
                .OrderBy(x => x.Type)
                .ThenBy(x => x.Name)
                .Select(x => new LocationResponse(
                    x.Id,
                    x.Code,
                    x.Name,
                    x.Type,
                    x.Status,
                    x.ParentLocationId,
                    x.Address,
                    x.Description,
                    x.Version
                ))
                .ToListAsync(ct)
        );

    [HttpGet("locations/{id:guid}")]
    public async Task<IActionResult> GetLocation(Guid id, CancellationToken ct)
    {
        var item = await database.Locations.AsNoTracking().SingleOrDefaultAsync(x => x.Id == id, ct);
        return item is null ? NotFound() : Ok(LocationResponse.From(item));
    }

    [HttpPost("locations")]
    [EnableRateLimiting(AuthenticationPolicies.AdminMasterDataWriteRateLimit)]
    public async Task<IActionResult> CreateLocation(LocationRequest request, CancellationToken ct)
    {
        var error = await ValidateLocation(request, null, ct);
        if (error is not null)
            return BadRequest(new { message = error });
        await using var tx = await database.Database.BeginTransactionAsync(ct);
        var type = request.Type!;
        var counter = await database.LocationCodeCounters.SingleOrDefaultAsync(x => x.Type == type, ct);
        if (counter is null)
        {
            counter = new LocationCodeCounter
            {
                Type = type,
                NextValue = 1,
                Version = 1,
            };
            database.Add(counter);
        }
        var code = string.IsNullOrWhiteSpace(request.Code) ? NextCode(type, counter.NextValue) : request.Code.Trim();
        if (string.IsNullOrWhiteSpace(request.Code))
            while (await database.Locations.AnyAsync(x => x.NormalizedCode == Normalize(code), ct))
                code = NextCode(type, ++counter.NextValue);
        if (await database.Locations.AnyAsync(x => x.NormalizedCode == Normalize(code), ct))
            return Conflict(new { message = "This location code is already in use." });
        if (string.IsNullOrWhiteSpace(request.Code))
        {
            counter.NextValue++;
            counter.Version++;
        }
        var item = new Location
        {
            Id = Guid.NewGuid(),
            Code = code,
            NormalizedCode = Normalize(code),
            Name = Clean(request.Name),
            NormalizedName = Normalize(request.Name),
            Type = type,
            Status = request.Status!,
            ParentLocationId = request.ParentId,
            Address = Clean(request.Address),
            Description = Clean(request.Description),
            Version = 1,
        };
        database.Locations.Add(item);
        await database.SaveChangesAsync(ct);
        return await SaveAudit(
            tx,
            AuditCode.LocationCreated,
            "locations",
            "Location",
            item.Id,
            "name,code,type,status,parent,address,description",
            ct
        )
            ? Created($"/api/admin/locations/{item.Id}", LocationResponse.From(item))
            : StatusCode(503, new { message = "Unable to save the location and its audit event." });
    }

    [HttpPut("locations/{id:guid}")]
    [EnableRateLimiting(AuthenticationPolicies.AdminMasterDataWriteRateLimit)]
    public async Task<IActionResult> UpdateLocation(Guid id, LocationRequest request, CancellationToken ct)
    {
        var item = await database.Locations.SingleOrDefaultAsync(x => x.Id == id, ct);
        if (item is null)
            return NotFound();
        if (request.Version != item.Version)
            return Conflict(new { message = "This location changed in another request. Reload and try again." });
        var error = await ValidateLocation(request, id, ct);
        if (error is not null)
            return BadRequest(new { message = error });
        if (item.Status == "Active" && request.Status != "Active")
            return Conflict(new { message = "Active locations cannot be deactivated through edit." });
        if (await database.Locations.AnyAsync(x => x.Id != id && x.NormalizedCode == Normalize(request.Code!), ct))
            return Conflict(new { message = "This location code is already in use." });
        await using var tx = await database.Database.BeginTransactionAsync(ct);
        item.Name = Clean(request.Name);
        item.NormalizedName = Normalize(request.Name);
        item.Code = request.Code!.Trim();
        item.NormalizedCode = Normalize(request.Code);
        item.Type = request.Type!;
        item.Status = request.Status!;
        item.ParentLocationId = request.ParentId;
        item.Address = Clean(request.Address);
        if (request.Description is not null)
            item.Description = Clean(request.Description);
        item.Version++;
        await database.SaveChangesAsync(ct);
        return await SaveAudit(
            tx,
            AuditCode.LocationUpdated,
            "locations",
            "Location",
            id,
            "name,code,type,status,parent,address,description",
            ct
        )
            ? Ok(LocationResponse.From(item))
            : StatusCode(503, new { message = "Unable to save the location and its audit event." });
    }

    [HttpPost("locations/{id:guid}/deactivation-review")]
    [EnableRateLimiting(AuthenticationPolicies.AdminMasterDataWriteRateLimit)]
    public async Task<IActionResult> ReviewLocation(Guid id, CancellationToken ct)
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

    [HttpGet("products")]
    public async Task<ActionResult<CatalogResponse>> GetProducts(CancellationToken ct)
    {
        var products = await database
            .Products.AsNoTracking()
            .Include(x => x.Variants)
            .OrderBy(x => x.Name)
            .ToListAsync(ct);
        var skus = await database.ProductSkus.AsNoTracking().ToListAsync(ct);
        var catalog = products.Select(x => ProductResponse.From(x, skus)).ToArray();
        return Ok(
            new CatalogResponse(
                catalog,
                await References<Category>(ct),
                await References<Brand>(ct),
                Array.Empty<OptionResponse>(),
                await References<Unit>(ct)
            )
        );
    }

    [HttpPost("products")]
    [EnableRateLimiting(AuthenticationPolicies.AdminMasterDataWriteRateLimit)]
    public async Task<IActionResult> CreateProduct(ProductRequest request, CancellationToken ct) =>
        await SaveProduct(null, request, ct);

    [HttpPut("products/{id:guid}")]
    [EnableRateLimiting(AuthenticationPolicies.AdminMasterDataWriteRateLimit)]
    public async Task<IActionResult> UpdateProduct(Guid id, ProductRequest request, CancellationToken ct) =>
        await SaveProduct(id, request, ct);

    [HttpGet("products/{id:guid}")]
    public async Task<IActionResult> GetProduct(Guid id, CancellationToken ct)
    {
        var item = await database
            .Products.AsNoTracking()
            .Include(x => x.Variants)
            .SingleOrDefaultAsync(x => x.Id == id, ct);
        if (item is null)
            return NotFound();
        return Ok(ProductResponse.From(item, await database.ProductSkus.AsNoTracking().ToListAsync(ct)));
    }

    [HttpGet("references/{kind}")]
    public async Task<IActionResult> GetReferences(string kind, CancellationToken ct) =>
        !ValidKind(kind) ? NotFound() : Ok(await ReferenceRows(kind, ct));

    [HttpGet("references/{kind}/{id:guid}")]
    public async Task<IActionResult> GetReference(string kind, Guid id, CancellationToken ct)
    {
        if (!ValidKind(kind))
            return NotFound();
        var row = await FindReference(kind, id, ct);
        return row is null ? NotFound() : Ok(ToReference(row));
    }

    [HttpPost("references/{kind}")]
    [EnableRateLimiting(AuthenticationPolicies.AdminMasterDataWriteRateLimit)]
    public async Task<IActionResult> CreateReference(string kind, ReferenceRequest request, CancellationToken ct)
    {
        if (!ValidKind(kind))
            return NotFound();
        var error = ReferenceError(kind, request);
        if (error is not null)
            return BadRequest(new { message = error });
        if (await ReferenceDuplicate(kind, request, null, ct))
            return Conflict(new { message = "A reference with this name or code already exists." });
        await using var tx = await database.Database.BeginTransactionAsync(ct);
        var row = CreateReferenceRow(kind, request);
        database.Add(row);
        await database.SaveChangesAsync(ct);
        return await SaveAudit(
            tx,
            AuditCode.ReferenceCreated,
            "catalog",
            kind[..^1],
            ReferenceId(row),
            "name,code,description,status",
            ct
        )
            ? Created($"/api/admin/references/{kind}/{ReferenceId(row)}", ToReference(row))
            : StatusCode(503, new { message = "Unable to save the reference and its audit event." });
    }

    [HttpPut("references/{kind}/{id:guid}")]
    [EnableRateLimiting(AuthenticationPolicies.AdminMasterDataWriteRateLimit)]
    public async Task<IActionResult> UpdateReference(
        string kind,
        Guid id,
        ReferenceRequest request,
        CancellationToken ct
    )
    {
        if (!ValidKind(kind))
            return NotFound();
        var row = await FindReference(kind, id, ct);
        if (row is null)
            return NotFound();
        if (VersionOf(row) != request.Version)
            return Conflict(new { message = "This reference changed in another request. Reload and try again." });
        var error = ReferenceError(kind, request);
        if (error is not null)
            return BadRequest(new { message = error });
        if (await ReferenceDuplicate(kind, request, id, ct))
            return Conflict(new { message = "A reference with this name or code already exists." });
        if (request.Status == "Inactive" && await ProductUsesReference(kind, id, ct))
            return Conflict(new { message = "This reference is used by products and cannot be deactivated." });
        if (kind == "units" && await database.Products.AnyAsync(x => x.BaseUnitId == id, ct))
        {
            var current = (Unit)row;
            if (current.MeasurementType != request.MeasurementType)
                return Conflict(new { message = "The measurement type cannot change while products use this unit." });
        }
        await using var tx = await database.Database.BeginTransactionAsync(ct);
        UpdateReferenceRow(row, request);
        await database.SaveChangesAsync(ct);
        return await SaveAudit(
            tx,
            AuditCode.ReferenceUpdated,
            "catalog",
            kind[..^1],
            id,
            "name,code,description,status",
            ct
        )
            ? Ok(ToReference(row))
            : StatusCode(503, new { message = "Unable to save the reference and its audit event." });
    }

    [HttpPatch("references/{kind}/{id:guid}/status")]
    [EnableRateLimiting(AuthenticationPolicies.AdminMasterDataWriteRateLimit)]
    public async Task<IActionResult> SetReferenceStatus(
        string kind,
        Guid id,
        StatusRequest request,
        CancellationToken ct
    )
    {
        if (!ValidKind(kind))
            return NotFound();
        var row = await FindReference(kind, id, ct);
        if (row is null)
            return NotFound();
        if (VersionOf(row) != request.Version)
            return Conflict(new { message = "This reference changed in another request. Reload and try again." });
        if (request.Status is not ("Active" or "Inactive"))
            return BadRequest(new { message = "Choose Active or Inactive." });
        if (request.Status == "Inactive" && await ProductUsesReference(kind, id, ct))
            return Conflict(new { message = "This reference is used by products and cannot be deactivated." });
        await using var tx = await database.Database.BeginTransactionAsync(ct);
        SetStatus(row, request.Status);
        IncrementVersion(row);
        await database.SaveChangesAsync(ct);
        return await SaveAudit(tx, AuditCode.ReferenceStatusChanged, "catalog", kind[..^1], id, "status", ct)
            ? NoContent()
            : StatusCode(503, new { message = "Unable to save the reference and its audit event." });
    }

    private async Task<IActionResult> SaveProduct(Guid? id, ProductRequest request, CancellationToken ct)
    {
        var isCreate = id is null;
        var item = isCreate
            ? new Product { Id = Guid.NewGuid(), Version = 1 }
            : await database.Products.Include(x => x.Variants).SingleOrDefaultAsync(x => x.Id == id, ct);
        if (item is null)
            return NotFound();
        if (!isCreate && request.Version != item.Version)
            return Conflict(new { message = "This product changed in another request. Reload and try again." });
        var error = await ProductError(request, id, ct);
        if (error is not null)
            return BadRequest(new { message = error });
        await using var tx = await database.Database.BeginTransactionAsync(ct);
        item.Name = Clean(request.Name);
        item.CategoryId = request.CategoryId;
        item.BrandId = request.BrandId;
        item.BaseUnitId = request.BaseUnitId;
        item.Packaging = Clean(request.Packaging);
        item.Status = request.Status!;
        if (isCreate)
            database.Products.Add(item);
        else
            item.Version++;
        var oldVariants = isCreate ? new List<ProductVariant>() : item.Variants.ToList();
        if (!isCreate)
        {
            database.ProductVariants.RemoveRange(oldVariants);
            database.ProductSkus.RemoveRange(
                await database.ProductSkus.Where(x => x.ProductId == item.Id).ToListAsync(ct)
            );
        }
        await database.SaveChangesAsync(ct);
        var variants = request.Variants ?? [];
        var rows = new List<(ProductVariant? Variant, string Sku)> { (null, request.Sku.Trim()) };
        foreach (var variant in variants)
        {
            var row = new ProductVariant
            {
                Id = Guid.NewGuid(),
                ProductId = item.Id,
                Size = Clean(variant.Size),
                NormalizedSize = Normalize(variant.Size),
                Barcode = Clean(variant.Barcode),
            };
            database.ProductVariants.Add(row);
            rows.Add((row, variant.Sku.Trim()));
        }
        foreach (var (variant, sku) in rows)
            database.ProductSkus.Add(
                new ProductSku
                {
                    Id = Guid.NewGuid(),
                    ProductId = item.Id,
                    VariantId = variant?.Id,
                    Sku = sku,
                    NormalizedSku = Normalize(sku),
                }
            );
        await database.SaveChangesAsync(ct);
        var savedProduct = await database
            .Products.AsNoTracking()
            .Include(x => x.Variants)
            .SingleAsync(x => x.Id == item.Id, ct);
        var savedSkus = await database.ProductSkus.AsNoTracking().ToListAsync(ct);
        return await SaveAudit(
            tx,
            isCreate ? AuditCode.ProductCreated : AuditCode.ProductUpdated,
            "catalog",
            "Product",
            item.Id,
            "name,sku,category,brand,unit,packaging,status,variants",
            ct
        )
            ? (
                isCreate
                    ? Created($"/api/admin/products/{item.Id}", ProductResponse.From(savedProduct, savedSkus))
                    : Ok(ProductResponse.From(savedProduct, savedSkus))
            )
            : StatusCode(503, new { message = "Unable to save the product and its audit event." });
    }

    private async Task<string?> ValidateLocation(LocationRequest r, Guid? id, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(r.Name) || r.Name.Trim().Length > 120)
            return "Enter a location name of up to 120 characters.";
        if (r.Type is not ("Branch" or "Warehouse" or "Storage") || r.Status is not ("Planned" or "Active"))
            return "Choose a supported location type and status.";
        if (
            r.Address?.Length > 300
            || r.Description?.Length > 500
            || r.Code?.Length > 24
            || r.Code is not null
                && r.Code.Length > 0
                && !System.Text.RegularExpressions.Regex.IsMatch(r.Code, "^[A-Za-z0-9-]{1,24}$")
        )
            return "A location field exceeds its supported format.";
        if (id is not null && string.IsNullOrWhiteSpace(r.Code))
            return "A location code is required when updating a location.";
        if (await database.Locations.AnyAsync(x => x.Id != id && x.NormalizedName == Normalize(r.Name), ct))
            return "This location name is already in use.";
        if (r.Type == "Storage" && r.ParentId is null)
            return "Storage requires a parent branch.";
        if (r.ParentId is { } parentId)
        {
            var parent = await database.Locations.SingleOrDefaultAsync(x => x.Id == parentId, ct);
            if (
                parent is null
                || parent.Type == "Storage"
                || r.Type == "Storage" && parent.Type != "Branch"
                || r.Status == "Active" && parent.Status != "Active"
                || parentId == id
            )
                return "Choose an eligible parent location.";
            var cursor = parent;
            var visited = new HashSet<Guid>();
            while (cursor.ParentLocationId is { } next)
            {
                if (!visited.Add(cursor.Id) || next == id)
                    return "Location parent relationships cannot contain a cycle.";
                var ancestor = await database.Locations.SingleOrDefaultAsync(x => x.Id == next, ct);
                if (ancestor is null)
                    return "The parent location tree is invalid.";
                cursor = ancestor;
            }
        }
        if (id is { } currentId)
        {
            var children = await database.Locations.Where(x => x.ParentLocationId == currentId).ToListAsync(ct);
            if (
                children.Count > 0
                && (r.Type == "Storage" || children.Any(x => x.Type == "Storage") && r.Type != "Branch")
            )
                return "Reassign child locations before changing this parent type.";
            if (r.Status == "Planned" && children.Any(x => x.Status == "Active"))
                return "Active child locations require an active parent.";
        }
        return null;
    }

    private async Task<string?> ProductError(ProductRequest r, Guid? id, CancellationToken ct)
    {
        if (
            string.IsNullOrWhiteSpace(r.Name)
            || r.Name.Trim().Length > 120
            || !SkuValid(r.Sku)
            || r.Packaging?.Length > 80
            || r.Status is not ("Active" or "Inactive")
        )
            return "Check product name, SKU, packaging and status.";
        if (
            !await database.Categories.AnyAsync(x => x.Id == r.CategoryId && x.Status == "Active", ct)
            || !await database.Units.AnyAsync(x => x.Id == r.BaseUnitId && x.Status == "Active", ct)
        )
            return "Choose an active category and base unit.";
        if (r.BrandId is { } brand && !await database.Brands.AnyAsync(x => x.Id == brand && x.Status == "Active", ct))
            return "Choose an active brand.";
        var variants = r.Variants ?? [];
        if (
            variants.Count > 100
            || variants.Any(v =>
                string.IsNullOrWhiteSpace(v.Size)
                || v.Size.Trim().Length > 80
                || !SkuValid(v.Sku)
                || v.Barcode?.Length > 64
                || v.Barcode?.Contains('\n') == true
                || v.Barcode?.Contains('\r') == true
            )
            || variants.Select(v => Normalize(v.Size)).Distinct().Count() != variants.Count
        )
            return "Check the product variants.";
        var all = new[] { r.Sku }.Concat(variants.Select(x => x.Sku)).Select(Normalize).ToArray();
        if (all.Distinct().Count() != all.Length)
            return "Product and variant SKUs must be unique.";
        var used = await database
            .ProductSkus.Where(x => x.ProductId != id)
            .Select(x => x.NormalizedSku)
            .ToListAsync(ct);
        if (all.Any(x => used.Contains(x)))
            return "A product or variant already uses one of these SKUs.";
        return null;
    }

    private async Task<bool> SaveAudit(
        Microsoft.EntityFrameworkCore.Storage.IDbContextTransaction tx,
        AuditCode code,
        string category,
        string target,
        Guid id,
        string fields,
        CancellationToken ct
    )
    {
        var actorId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        var actorName = User.Identity?.Name;
        var actor = actorId is null
            ? null
            : new AuthenticatedUser(
                actorId,
                string.IsNullOrWhiteSpace(actorName) ? "Account" : actorName,
                sessions.CurrentUser?.Roles ?? []
            );
        return await audit.CommitAsync(
            tx,
            audit.CreateBusiness(code, category, actor, target, id.ToString("D"), fields),
            ct
        );
    }

    private async Task<IReadOnlyList<ReferenceResponse>> References<T>(CancellationToken ct)
        where T : class => (await Set<T>().AsNoTracking().ToListAsync(ct)).Select(ToReference).ToArray();

    private DbSet<T> Set<T>()
        where T : class => database.Set<T>();

    private static bool ValidKind(string kind) => kind is "categories" or "brands" or "units";

    private static string Normalize(string? value) =>
        string.Join(" ", (value ?? "").Trim().Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries))
            .ToUpperInvariant();

    private static string Clean(string? value) =>
        string.Join(" ", (value ?? "").Trim().Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));

    private static string NextCode(string type, int number) =>
        $"{(type == "Branch" ? "BR" : type == "Warehouse" ? "WH" : "ST")}-{number:000}";

    private static bool SkuValid(string? value) =>
        value is { Length: > 0 and <= 64 }
        && System.Text.RegularExpressions.Regex.IsMatch(value.Trim(), "^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$");

    private static long VersionOf(object row) =>
        row switch
        {
            Category x => x.Version,
            Brand x => x.Version,
            Unit x => x.Version,
            _ => 0,
        };

    private static Guid ReferenceId(object row) =>
        row switch
        {
            Category x => x.Id,
            Brand x => x.Id,
            Unit x => x.Id,
            _ => Guid.Empty,
        };

    private async Task<object?> FindReference(string kind, Guid id, CancellationToken ct) =>
        kind switch
        {
            "categories" => await database.Categories.FindAsync([id], ct),
            "brands" => await database.Brands.FindAsync([id], ct),
            "units" => await database.Units.FindAsync([id], ct),
            _ => null,
        };

    private async Task<bool> ReferenceDuplicate(string kind, ReferenceRequest r, Guid? id, CancellationToken ct) =>
        kind switch
        {
            "categories" => await database.Categories.AnyAsync(
                x => x.Id != id && (x.NormalizedName == Normalize(r.Name) || x.NormalizedCode == Normalize(r.Code)),
                ct
            ),
            "brands" => await database.Brands.AnyAsync(
                x => x.Id != id && (x.NormalizedName == Normalize(r.Name) || x.NormalizedCode == Normalize(r.Code)),
                ct
            ),
            _ => await database.Units.AnyAsync(
                x => x.Id != id && (x.NormalizedName == Normalize(r.Name) || x.NormalizedCode == Normalize(r.Code)),
                ct
            ),
        };

    private async Task<bool> ProductUsesReference(string kind, Guid id, CancellationToken ct) =>
        kind switch
        {
            "categories" => await database.Products.AnyAsync(x => x.CategoryId == id, ct),
            "brands" => await database.Products.AnyAsync(x => x.BrandId == id, ct),
            _ => await database.Products.AnyAsync(x => x.BaseUnitId == id, ct),
        };

    private string? ReferenceError(string kind, ReferenceRequest r) =>
        string.IsNullOrWhiteSpace(r.Name)
        || r.Name.Trim().Length > 120
        || !System.Text.RegularExpressions.Regex.IsMatch(r.Code ?? "", "^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$")
        || r.Description?.Length > 300
        || r.Status is not ("Active" or "Inactive")
        || kind == "units"
            && (
                r.MeasurementType is not ("Count" or "Weight" or "Volume" or "Packaging")
                || r.Conversion?.Length > 160
                || r.Conversion?.Contains('\n') == true
                || r.Conversion?.Contains('\r') == true
            )
            ? "Check the reference name, code, status and supported fields."
            : null;

    private object CreateReferenceRow(string kind, ReferenceRequest r) =>
        kind switch
        {
            "categories" => new Category
            {
                Id = Guid.NewGuid(),
                Name = Clean(r.Name),
                NormalizedName = Normalize(r.Name),
                Code = r.Code!.Trim(),
                NormalizedCode = Normalize(r.Code),
                Description = Clean(r.Description),
                Status = r.Status!,
            },
            "brands" => new Brand
            {
                Id = Guid.NewGuid(),
                Name = Clean(r.Name),
                NormalizedName = Normalize(r.Name),
                Code = r.Code!.Trim(),
                NormalizedCode = Normalize(r.Code),
                Description = Clean(r.Description),
                Status = r.Status!,
            },
            _ => new Unit
            {
                Id = Guid.NewGuid(),
                Name = Clean(r.Name),
                NormalizedName = Normalize(r.Name),
                Code = r.Code!.Trim(),
                NormalizedCode = Normalize(r.Code),
                Description = Clean(r.Description),
                Status = r.Status!,
                MeasurementType = r.MeasurementType!,
                Conversion = Clean(r.Conversion),
            },
        };

    private static ReferenceResponse ToReference(object row) =>
        row switch
        {
            Category x => new(x.Id, x.Name, x.Code, x.Description, x.Status, null, null, x.Version),
            Brand x => new(x.Id, x.Name, x.Code, x.Description, x.Status, null, null, x.Version),
            Unit x => new(x.Id, x.Name, x.Code, x.Description, x.Status, x.MeasurementType, x.Conversion, x.Version),
            _ => throw new InvalidOperationException(),
        };

    private static void UpdateReferenceRow(object row, ReferenceRequest r)
    {
        switch (row)
        {
            case Category x:
                x.Name = Clean(r.Name);
                x.NormalizedName = Normalize(r.Name);
                x.Code = r.Code!.Trim();
                x.NormalizedCode = Normalize(r.Code);
                x.Description = Clean(r.Description);
                x.Status = r.Status!;
                x.Version++;
                break;
            case Brand x:
                x.Name = Clean(r.Name);
                x.NormalizedName = Normalize(r.Name);
                x.Code = r.Code!.Trim();
                x.NormalizedCode = Normalize(r.Code);
                x.Description = Clean(r.Description);
                x.Status = r.Status!;
                x.Version++;
                break;
            case Unit x:
                x.Name = Clean(r.Name);
                x.NormalizedName = Normalize(r.Name);
                x.Code = r.Code!.Trim();
                x.NormalizedCode = Normalize(r.Code);
                x.Description = Clean(r.Description);
                x.Status = r.Status!;
                x.MeasurementType = r.MeasurementType!;
                x.Conversion = Clean(r.Conversion);
                x.Version++;
                break;
        }
    }

    private static void SetStatus(object row, string status)
    {
        switch (row)
        {
            case Category x:
                x.Status = status;
                break;
            case Brand x:
                x.Status = status;
                break;
            case Unit x:
                x.Status = status;
                break;
        }
    }

    private static void IncrementVersion(object row)
    {
        switch (row)
        {
            case Category x:
                x.Version++;
                break;
            case Brand x:
                x.Version++;
                break;
            case Unit x:
                x.Version++;
                break;
        }
    }

    private async Task<object[]> ReferenceRows(string kind, CancellationToken ct) =>
        kind switch
        {
            "categories" => (await References<Category>(ct)).Cast<object>().ToArray(),
            "brands" => (await References<Brand>(ct)).Cast<object>().ToArray(),
            _ => (await References<Unit>(ct)).Cast<object>().ToArray(),
        };
}

public sealed record LocationRequest(
    [Required] string Name,
    [Required] string Type,
    [Required] string Status,
    Guid? ParentId,
    string? Address,
    string? Code,
    string? Description,
    int Version = 0
);

public sealed record LocationResponse(
    Guid Id,
    string Code,
    string Name,
    string Type,
    string Status,
    Guid? ParentId,
    string Address,
    string Description,
    int Version
)
{
    public static LocationResponse From(Location x) =>
        new(x.Id, x.Code, x.Name, x.Type, x.Status, x.ParentLocationId, x.Address, x.Description, x.Version);
}

public sealed record ReferenceRequest(
    [Required] string Name,
    [Required] string Code,
    string? Description,
    [Required] string Status,
    string? MeasurementType,
    string? Conversion,
    int Version = 0
);

public sealed record StatusRequest([Required] string Status, int Version);

public sealed record ReferenceResponse(
    Guid Id,
    string Name,
    string Code,
    string Description,
    string Status,
    string? MeasurementType,
    string? Conversion,
    int Version
);

public sealed record ProductVariantRequest([Required] string Size, [Required] string Sku, string? Barcode);

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record ProductRequest(
    [Required] string Name,
    [Required] string Sku,
    Guid CategoryId,
    Guid? BrandId,
    Guid BaseUnitId,
    string? Packaging,
    [Required] string Status,
    IReadOnlyList<ProductVariantRequest>? Variants,
    int Version = 0
);

public sealed record ProductVariantResponse(string Size, string Sku, string Barcode);

public sealed record ProductResponse(
    Guid Id,
    string Name,
    string Sku,
    Guid CategoryId,
    Guid? BrandId,
    Guid BaseUnitId,
    string Packaging,
    string Status,
    IReadOnlyList<ProductVariantResponse> Variants,
    int Version
)
{
    public static ProductResponse From(Product x, IReadOnlyCollection<ProductSku> skus)
    {
        var baseSku = skus.SingleOrDefault(s => s.ProductId == x.Id && s.VariantId is null)?.Sku ?? "";
        return new(
            x.Id,
            x.Name,
            baseSku,
            x.CategoryId,
            x.BrandId,
            x.BaseUnitId,
            x.Packaging,
            x.Status,
            x.Variants.OrderBy(v => v.Size)
                .Select(v => new ProductVariantResponse(
                    v.Size,
                    skus.SingleOrDefault(s => s.VariantId == v.Id)?.Sku ?? "",
                    v.Barcode
                ))
                .ToArray(),
            x.Version
        );
    }
}

public sealed record OptionResponse(Guid Id, string Name);

public sealed record CatalogResponse(
    IReadOnlyList<ProductResponse> Products,
    IReadOnlyList<ReferenceResponse> Categories,
    IReadOnlyList<ReferenceResponse> Brands,
    IReadOnlyList<OptionResponse> Suppliers,
    IReadOnlyList<ReferenceResponse> Units
);

public sealed class MasterDataConflictFilter : Microsoft.AspNetCore.Mvc.Filters.ExceptionFilterAttribute
{
    public override void OnException(Microsoft.AspNetCore.Mvc.Filters.ExceptionContext context)
    {
        if (context.Exception is DbUpdateConcurrencyException)
        {
            context.Result = new ConflictObjectResult(
                new { message = "This record changed in another request. Reload and retry." }
            );
            context.ExceptionHandled = true;
            return;
        }
        if (context.Exception is DbUpdateException update && IsUniqueConstraint(update))
        {
            context.Result = new ConflictObjectResult(
                new { message = "A record with the same normalized name, code or SKU already exists." }
            );
            context.ExceptionHandled = true;
        }
    }

    private static bool IsUniqueConstraint(Exception error)
    {
        for (var current = error.InnerException; current is not null; current = current.InnerException)
        {
            var state = current.GetType().GetProperty("SqlState")?.GetValue(current) as string;
            if (state == "23505")
                return true;
            var code = current.GetType().GetProperty("SqliteErrorCode")?.GetValue(current);
            if (code is int sqliteCode && sqliteCode == 19)
                return true;
        }
        return false;
    }
}
