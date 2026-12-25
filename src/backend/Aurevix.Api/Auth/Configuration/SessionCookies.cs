namespace Aurevix.Api.Auth;

/// <summary>
/// Lets a page reload restore the session. Each area has its own cookie, which JavaScript cannot
/// read and which the browser sends only to that area's restore address.
/// </summary>
public sealed record SessionCookie(string Name, string RestorePath, params string[] Roles)
{
    private CookieOptions Options =>
        new()
        {
            HttpOnly = true,
            Secure = true,
            SameSite = SameSiteMode.Strict,
            Path = RestorePath,
        };

    /// <summary>An Admin may hold more roles. Every other account must have exactly one.</summary>
    public bool Accepts(IReadOnlyList<string> roles) =>
        Roles.Contains(SystemRoles.Admin)
            ? roles.Contains(SystemRoles.Admin)
            : roles.Count == 1 && Roles.Contains(roles[0]);

    public void Write(HttpResponse response, string token) => response.Cookies.Append(Name, token, Options);

    public void Delete(HttpResponse response) => response.Cookies.Delete(Name, Options);
}

public static class SessionCookies
{
    public const string RestoreHeader = "X-Aurevix-Restore";

    public static readonly SessionCookie Admin = new(
        "aurevix-admin-session",
        "/api/auth/admin-session",
        SystemRoles.Admin
    );
    public static readonly SessionCookie Branch = new(
        "aurevix-branch-session",
        "/api/auth/branch-session",
        SystemRoles.BranchManager,
        SystemRoles.BranchStaff
    );
    public static readonly SessionCookie Purchasing = new(
        "aurevix-purchasing-session",
        "/api/auth/purchasing-session",
        SystemRoles.PurchasingManager
    );
    public static readonly SessionCookie Supplier = new(
        "aurevix-supplier-session",
        "/api/auth/supplier-session",
        SystemRoles.Supplier
    );
    public static readonly SessionCookie Warehouse = new(
        "aurevix-warehouse-session",
        "/api/auth/warehouse-session",
        SystemRoles.WarehouseManager,
        SystemRoles.WarehouseStaff
    );

    private static readonly SessionCookie[] All = [Admin, Branch, Purchasing, Supplier, Warehouse];

    /// <summary>Keeps the cookie of the signed-in area and removes the others.</summary>
    public static void Write(HttpResponse response, LoginResponse login)
    {
        foreach (var cookie in All)
        {
            // An account that is still being set up gets no cookie, so a reload asks for a new sign-in.
            if (login.SetupStep is null && cookie.Accepts(login.User.Roles))
                cookie.Write(response, login.AccessToken);
            else
                cookie.Delete(response);
        }
    }

    public static void DeleteAll(HttpResponse response)
    {
        foreach (var cookie in All)
            cookie.Delete(response);
    }

    /// <summary>
    /// The saved token, but only for a real restore request. Another website cannot send the custom
    /// header, so it cannot start a restore.
    /// </summary>
    public static string? ReadRestoreToken(HttpRequest request)
    {
        if (
            !HttpMethods.IsPost(request.Method)
            || request.Headers[RestoreHeader] != "1"
            || request.Headers.ContainsKey("Authorization")
        )
            return null;
        var cookie = All.FirstOrDefault(item => request.Path == item.RestorePath);
        return cookie is null ? null : request.Cookies[cookie.Name];
    }
}
