using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Authorization.Policy;

namespace Aurevix.Api.Auth;

public sealed class AdminAuthorizationAuditHandler : IAuthorizationMiddlewareResultHandler
{
    private readonly AuthorizationMiddlewareResultHandler defaultHandler = new();

    public async Task HandleAsync(
        RequestDelegate next,
        HttpContext context,
        AuthorizationPolicy policy,
        PolicyAuthorizationResult result
    )
    {
        if (
            result.Forbidden
            && context
                .GetEndpoint()
                ?.Metadata.GetOrderedMetadata<IAuthorizeData>()
                .Any(item => item.Policy == AuthenticationPolicies.AdminAccess) == true
            && context.RequestServices.GetRequiredService<AuthenticationSessionService>().CurrentUser is { } actor
        )
        {
            var writer = context.RequestServices.GetRequiredService<AuditEventWriter>();
            await writer.RecordAsync(writer.Create(AuditCode.AdminAccessDenied, actor), context.RequestAborted);
        }
        await defaultHandler.HandleAsync(next, context, policy, result);
    }
}
