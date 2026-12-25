using Aurevix.Api.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Supplier;

public sealed class SupplierOfferNotFoundException : Exception;

public sealed class SupplierOfferStaleException : Exception;

public sealed class SupplierOfferDuplicateException : Exception;

/// <summary>Turns the offer exceptions into 404 and 409 answers for suppliers and for Purchasing.</summary>
internal sealed class SupplierOfferErrorsAttribute : ExceptionFilterAttribute
{
    private const string Duplicate = "You already have an offer for this product SKU. Edit the existing offer.";

    public override void OnException(ExceptionContext context)
    {
        context.Result = context.Exception switch
        {
            SupplierOfferNotFoundException => new NotFoundResult(),
            SupplierOfferStaleException => Conflict("This offer changed or is no longer active. Reload and try again."),
            SupplierOfferDuplicateException => Conflict(Duplicate),
            DbUpdateConcurrencyException => Conflict("This offer changed in another request. Reload and try again."),
            // Two requests can pass the duplicate check together. The database then refuses the second one.
            DbUpdateException error when DatabaseErrors.IsUniqueViolation(error) => Conflict(Duplicate),
            _ => context.Result,
        };
    }

    private static ConflictObjectResult Conflict(string message) => new(new { message });
}
