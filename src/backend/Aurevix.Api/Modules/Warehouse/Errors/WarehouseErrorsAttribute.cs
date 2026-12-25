using Aurevix.Api.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Warehouse;

/// <summary>
/// Turns the warehouse exceptions into clear 400, 404 and 409 answers for every warehouse endpoint.
/// Other exceptions stay unhandled, so the API answers 500 without showing internal details.
/// </summary>
internal sealed class WarehouseErrorsAttribute : ExceptionFilterAttribute
{
    public override void OnException(ExceptionContext context)
    {
        var problem = context.Exception switch
        {
            WarehouseNotFoundException e => Problem(StatusCodes.Status404NotFound, e.Message),
            WarehouseValidationException e => new ValidationProblemDetails(
                new Dictionary<string, string[]> { [e.Field] = [e.Message] }
            )
            {
                Status = StatusCodes.Status400BadRequest,
            },
            WarehouseConflictException e => Problem(StatusCodes.Status409Conflict, e.Message),
            DbUpdateConcurrencyException => Problem(
                StatusCodes.Status409Conflict,
                "The record changed. Refresh and review it before retrying."
            ),
            DbUpdateException e when DatabaseErrors.IsUniqueViolation(e) => Problem(
                StatusCodes.Status409Conflict,
                "This record already exists. Refresh before retrying."
            ),
            _ => null,
        };
        if (problem is null)
            return;

        // Some screens read "message", others read "title" or "errors". All three stay available.
        problem.Extensions["message"] =
            context.Exception is DbUpdateException ? problem.Title : context.Exception.Message;
        context.Result = new ObjectResult(problem) { StatusCode = problem.Status };
    }

    private static ProblemDetails Problem(int status, string title) => new() { Status = status, Title = title };
}
