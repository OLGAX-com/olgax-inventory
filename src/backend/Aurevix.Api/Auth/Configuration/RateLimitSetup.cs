using System.Globalization;
using System.Security.Claims;
using System.Threading.RateLimiting;
using Aurevix.Api.Shared.Chat.Contracts;
using Microsoft.AspNetCore.RateLimiting;

namespace Aurevix.Api.Auth;

/// <summary>
/// How often one address or one account may call an endpoint. To change a limit, edit one line of
/// AddAurevixRateLimits.
/// </summary>
public static class RateLimitSetup
{
    private static readonly TimeSpan OneMinute = TimeSpan.FromMinutes(1);

    public static void AddAurevixRateLimits(this IServiceCollection services) =>
        services.AddRateLimiter(options =>
        {
            Limit(AuthenticationPolicies.LoginRateLimit, Address, 10, OneMinute);
            Limit(AuthenticationPolicies.VerificationRateLimit, Address, 30, TimeSpan.FromMinutes(5));
            Limit(AuthenticationPolicies.PasswordChangeRateLimit, AccountOrAddress, 5, TimeSpan.FromMinutes(15));
            Limit(AuthenticationPolicies.AuditReadRateLimit, Account, 120, OneMinute);
            Limit(AuthenticationPolicies.ProfileUpdateRateLimit, Account, 30, OneMinute);
            Limit(AuthenticationPolicies.AdminMasterDataWriteRateLimit, Account, 60, OneMinute);
            Limit(ChatRateLimitPolicy.Api, Account, 120, OneMinute);
            Limit(ChatRateLimitPolicy.ContactSearch, Account, 30, OneMinute);

            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.OnRejected = WriteRejectionAsync;

            void Limit(string policy, Func<HttpContext, string> caller, int requests, TimeSpan window) =>
                options.AddPolicy(policy, context =>
                    RateLimitPartition.GetFixedWindowLimiter(caller(context), _ => new FixedWindowRateLimiterOptions
                    {
                        PermitLimit = requests,
                        Window = window,
                        QueueLimit = 0,
                    })
                );
        });

    private static string Address(HttpContext context) => context.Connection.RemoteIpAddress?.ToString() ?? "unknown";

    private static string Account(HttpContext context) =>
        context.User.FindFirstValue(ClaimTypes.NameIdentifier) ?? "anonymous";

    private static string AccountOrAddress(HttpContext context) =>
        context.User.FindFirstValue(ClaimTypes.NameIdentifier) ?? Address(context);

    private static async ValueTask WriteRejectionAsync(OnRejectedContext context, CancellationToken cancellationToken)
    {
        var response = context.HttpContext.Response;
        if (context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retryAfter))
            response.Headers.RetryAfter = Math.Ceiling(retryAfter.TotalSeconds).ToString(CultureInfo.InvariantCulture);
        await response.WriteAsJsonAsync(
            new { message = "Too many requests. Please wait and try again." },
            cancellationToken
        );
    }
}
