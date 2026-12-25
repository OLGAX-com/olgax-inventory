using Aurevix.Api.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Branch;

/// <summary>Answers 409 with a clear text when another request changed or added the same record first.</summary>
internal sealed class BranchConflictsAttribute : ExceptionFilterAttribute
{
    public override void OnException(ExceptionContext context)
    {
        var message = context.Exception switch
        {
            DbUpdateConcurrencyException => "This record changed. Reload before retrying.",
            DbUpdateException error when DatabaseErrors.IsUniqueViolation(error) =>
                "This record already exists. Reload before retrying.",
            _ => null,
        };
        if (message is not null)
            context.Result = new ConflictObjectResult(message);
    }
}
