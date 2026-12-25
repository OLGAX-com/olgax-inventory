using System.Security.Claims;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Supplier;

/// <summary>
/// Shared parts of the supplier portal controllers. Suppliers use api/supplier. Purchasing Managers
/// see the other side of the same records under api/purchasing/supplier-portal.
/// </summary>
[ApiController, Authorize, ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[SupplierConflicts, Route("api/supplier")]
public abstract class SupplierPortalControllerBase(ApplicationDbContext db) : ControllerBase
{
    protected const string Buyer = SystemRoles.PurchasingManager;
    protected const string Seller = SystemRoles.Supplier;
    protected const string Purchasing = "~/api/purchasing/supplier-portal";

    protected ApplicationDbContext Db => db;
    protected string Actor => User.FindFirstValue(ClaimTypes.NameIdentifier)!;

    protected IActionResult Stale() => SupplierConflictsAttribute.Answer();

    /// <summary>The business change, its event and its email are saved together or not at all.</summary>
    protected async Task<IActionResult> Save(CancellationToken ct)
    {
        await db.SaveChangesAsync(ct);
        return NoContent();
    }
}

/// <summary>Answers 409 when another request changed or added the same record first.</summary>
internal sealed class SupplierConflictsAttribute : ExceptionFilterAttribute
{
    internal static ConflictObjectResult Answer() =>
        new(new { message = "The record has changed. Refresh the workspace and try again." });

    public override void OnException(ExceptionContext context)
    {
        if (
            context.Exception is DbUpdateConcurrencyException
            || (context.Exception is DbUpdateException error && DatabaseErrors.IsUniqueViolation(error))
        )
            context.Result = Answer();
    }
}
