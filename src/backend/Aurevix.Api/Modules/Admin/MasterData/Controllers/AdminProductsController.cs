using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Admin.MasterData;

[ApiController]
[Route("api/admin/products")]
[Authorize(Policy = AuthenticationPolicies.AdminAccess)]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[MasterDataConflictFilter]
public sealed class AdminProductsController(
    ApplicationDbContext database,
    ProductValidator validator,
    ProductVariantService variants,
    AuditEventWriter audit,
    AuthenticationSessionService sessions
) : ControllerBase
{
    private const string AuditedFields = "name,sku,category,brand,unit,packaging,status,variants";

    [HttpGet]
    public async Task<ActionResult<CatalogResponse>> GetCatalog(CancellationToken ct)
    {
        var products = await database
            .Products.AsNoTracking()
            .Include(x => x.Variants)
            .OrderBy(x => x.Name)
            .ToListAsync(ct);
        var skus = (await database.ProductSkus.AsNoTracking().ToListAsync(ct)).ToLookup(x => x.ProductId);
        return Ok(
            new CatalogResponse(
                products.Select(product => ProductResponse.From(product, skus[product.Id])).ToArray(),
                await ReferencesAsync(database.Categories, ct),
                await ReferencesAsync(database.Brands, ct),
                [],
                await ReferencesAsync(database.Units, ct)
            )
        );
    }

    [HttpGet("{id:guid}")]
    public async Task<IActionResult> Get(Guid id, CancellationToken ct)
    {
        var product = await FindResponseAsync(id, ct);
        return product is null ? NotFound() : Ok(product);
    }

    [HttpPost]
    [EnableRateLimiting(AuthenticationPolicies.AdminMasterDataWriteRateLimit)]
    public async Task<IActionResult> Create(ProductRequest request, CancellationToken ct)
    {
        var error = await validator.FindErrorAsync(request, null, ct);
        if (error is not null)
            return BadRequest(new { message = error });

        var product = new Product { Id = Guid.NewGuid(), Version = 1 };
        database.Products.Add(product);
        var saved = await SaveAsync(product, request, AuditCode.ProductCreated, ct);
        return saved is null ? AuditFailed() : Created($"/api/admin/products/{product.Id}", saved);
    }

    [HttpPut("{id:guid}")]
    [EnableRateLimiting(AuthenticationPolicies.AdminMasterDataWriteRateLimit)]
    public async Task<IActionResult> Update(Guid id, ProductRequest request, CancellationToken ct)
    {
        var product = await database.Products.Include(x => x.Variants).SingleOrDefaultAsync(x => x.Id == id, ct);
        if (product is null)
            return NotFound();
        if (request.Version != product.Version)
            return Conflict(new { message = "This product changed in another request. Reload and try again." });
        var error = await validator.FindErrorAsync(request, id, ct);
        if (error is not null)
            return BadRequest(new { message = error });

        product.Version++;
        var saved = await SaveAsync(product, request, AuditCode.ProductUpdated, ct);
        return saved is null ? AuditFailed() : Ok(saved);
    }

    /// <summary>Saves the product, its variants and the audit event together. Returns null when that fails.</summary>
    private async Task<ProductResponse?> SaveAsync(
        Product product,
        ProductRequest request,
        AuditCode code,
        CancellationToken ct
    )
    {
        product.Name = MasterDataText.Clean(request.Name);
        product.CategoryId = request.CategoryId;
        product.BrandId = request.BrandId;
        product.BaseUnitId = request.BaseUnitId;
        product.Packaging = MasterDataText.Clean(request.Packaging);
        product.Status = request.Status;

        await using var transaction = await database.Database.BeginTransactionAsync(ct);
        await variants.SaveAsync(product, request, ct);
        var saved = await FindResponseAsync(product.Id, ct);
        var committed = await audit.CommitAsync(
            transaction,
            audit.CreateBusiness(
                code,
                "catalog",
                sessions.CurrentUser,
                "Product",
                product.Id.ToString("D"),
                AuditedFields
            ),
            ct
        );
        return committed ? saved : null;
    }

    private async Task<ProductResponse?> FindResponseAsync(Guid id, CancellationToken ct)
    {
        var product = await database
            .Products.AsNoTracking()
            .Include(x => x.Variants)
            .SingleOrDefaultAsync(x => x.Id == id, ct);
        if (product is null)
            return null;
        var skus = await database.ProductSkus.AsNoTracking().Where(x => x.ProductId == id).ToListAsync(ct);
        return ProductResponse.From(product, skus);
    }

    private static async Task<IReadOnlyList<ReferenceResponse>> ReferencesAsync<T>(
        IQueryable<T> rows,
        CancellationToken ct
    )
        where T : class, ICatalogReference =>
        (await rows.AsNoTracking().ToListAsync(ct)).Select(row => ReferenceResponse.From(row)).ToArray();

    private ObjectResult AuditFailed() =>
        StatusCode(503, new { message = "Unable to save the product and its audit event." });
}
