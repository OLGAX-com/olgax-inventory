using Aurevix.Api.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.EntityFrameworkCore;

namespace Aurevix.Api.Modules.Admin.MasterData;

/// <summary>
/// Two Admins can pass validation at the same time. The database then refuses the second save.
/// This filter turns that refusal into a 409 answer instead of a server error.
/// </summary>
public sealed class MasterDataConflictFilter : ExceptionFilterAttribute
{
    public const string ChangedMessage = "This record changed in another request. Reload and retry.";
    public const string DuplicateMessage = "A record with the same normalized name, code or SKU already exists.";
    public const string InUseMessage =
        "An item you removed is still used by stock, orders or supplier offers. Reload and keep it.";

    public override void OnException(ExceptionContext context)
    {
        var message = context.Exception switch
        {
            DbUpdateConcurrencyException => ChangedMessage,
            DbUpdateException error when DatabaseErrors.IsForeignKeyViolation(error) => InUseMessage,
            DbUpdateException error when DatabaseErrors.IsUniqueViolation(error) => DuplicateMessage,
            _ => null,
        };
        if (message is null)
            return;

        context.Result = new ConflictObjectResult(new { message });
        context.ExceptionHandled = true;
    }
}
