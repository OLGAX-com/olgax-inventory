using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Admin.MasterData;
using Aurevix.Api.Modules.Branch;
using Aurevix.Api.Modules.Purchasing.Orders;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.Configuration;
using Microsoft.IdentityModel.Tokens;
using Xunit;

namespace Aurevix.Api.Tests;

public class AuthenticationTests
{
    [Theory]
    [InlineData("missing-key")]
    [InlineData("short-key")]
    [InlineData("missing-issuer")]
    [InlineData("missing-audience")]
    public void Incomplete_signing_configuration_fails_closed_without_disclosing_the_key(string missing)
    {
        var key = Convert.ToBase64String(System.Security.Cryptography.RandomNumberGenerator.GetBytes(64));
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(
                new Dictionary<string, string?>
                {
                    ["Jwt:Key"] =
                        missing == "missing-key" ? null
                        : missing == "short-key" ? key[..8]
                        : key,
                    ["Jwt:Issuer"] = missing == "missing-issuer" ? " " : AuthenticationFactory.Issuer,
                    ["Jwt:Audience"] = missing == "missing-audience" ? null : AuthenticationFactory.Audience,
                }
            )
            .Build();
        var error = Assert.Throws<InvalidOperationException>(() => JwtSettings.Read(configuration));
        Assert.DoesNotContain(key[..8], error.Message);
    }

    private static void Authenticate(HttpClient client, string token) =>
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);

    [Fact]
    public async Task Login_preserves_contract_and_persists_only_session_digests()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var user = await factory.CreateUserAsync();
        using var response = await client.PostAsJsonAsync(
            "/api/auth/login",
            new { username = " " + user.UserName + " ", password = factory.Password }
        );
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.True(response.Headers.CacheControl?.NoStore);
        var login = (await response.Content.ReadFromJsonAsync<LoginResponse>())!;
        Assert.Equal("Login successful", login.Message);
        Assert.Equal(user.Id, login.User.Id);
        Assert.Contains("Admin", login.User.Roles);
        Assert.InRange(login.ExpiresAtUtc - DateTime.UtcNow, TimeSpan.FromMinutes(29), TimeSpan.FromMinutes(31));
        var token = new JwtSecurityTokenHandler().ReadJwtToken(login.AccessToken);
        Assert.Equal(SecurityAlgorithms.HmacSha256, token.Header.Alg);
        var sid = token.Claims.Single(claim => claim.Type == "sid").Value;
        Assert.Equal(32, Base64UrlEncoder.DecodeBytes(sid).Length);
        using var database = new ApplicationDbContext(factory.DatabaseOptions);
        var session = await database.AuthenticationSessions.SingleAsync();
        Assert.Equal(AuthenticationSessionService.Hash(sid), session.Id);
        Assert.NotEqual(sid, session.Id);
        Assert.NotEqual(user.SecurityStamp, session.SecurityStampHash);
        Assert.NotEqual(factory.Password, (await database.Users.SingleAsync()).PasswordHash);
        Authenticate(client, login.AccessToken);
        var me = await client.GetFromJsonAsync<AuthenticatedUser>("/api/auth/me");
        Assert.Equal(user.Id, me!.Id);
        Assert.Equal(login.User.Roles, me.Roles);
        Assert.Equal(HttpStatusCode.NoContent, (await client.GetAsync("/api/admin/access")).StatusCode);
    }

    [Fact]
    public async Task Admin_http_only_cookie_restores_the_current_session_and_logout_prevents_replay()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var user = await factory.CreateUserAsync("Admin");
        using var loginReply = await client.PostAsJsonAsync(
            "/api/auth/login",
            new { username = user.UserName, password = factory.Password }
        );
        Assert.Equal(HttpStatusCode.OK, loginReply.StatusCode);
        var login = (await loginReply.Content.ReadFromJsonAsync<LoginResponse>())!;
        var cookieHeader = loginReply
            .Headers.GetValues("Set-Cookie")
            .SingleOrDefault(value => value.StartsWith("aurevix-admin-session=", StringComparison.OrdinalIgnoreCase));
        Assert.NotNull(cookieHeader);
        Assert.Contains("; path=/api/auth/admin-session", cookieHeader, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("; secure", cookieHeader, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("; httponly", cookieHeader, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("; samesite=strict", cookieHeader, StringComparison.OrdinalIgnoreCase);
        var cookie = cookieHeader.Split(';', 2)[0];
        Assert.EndsWith(login.AccessToken, cookie, StringComparison.Ordinal);

        using var restoreClient = factory.NewClient();
        using var restoreRequest = new HttpRequestMessage(HttpMethod.Post, "/api/auth/admin-session");
        restoreRequest.Headers.Add("X-Aurevix-Restore", "1");
        restoreRequest.Headers.TryAddWithoutValidation("Cookie", cookie);
        using var restoredReply = await restoreClient.SendAsync(restoreRequest);
        Assert.Equal(HttpStatusCode.OK, restoredReply.StatusCode);
        var restored = (await restoredReply.Content.ReadFromJsonAsync<LoginResponse>())!;
        Assert.Equal(login.AccessToken, restored.AccessToken);
        Assert.Equal(user.Id, restored.User.Id);
        Assert.Contains("Admin", restored.User.Roles);
        Assert.True(Math.Abs((restored.ExpiresAtUtc - login.ExpiresAtUtc).TotalSeconds) < 1);

        using var logoutRequest = new HttpRequestMessage(HttpMethod.Post, "/api/auth/logout");
        logoutRequest.Headers.Authorization = new AuthenticationHeaderValue("Bearer", login.AccessToken);
        using var logoutReply = await client.SendAsync(logoutRequest);
        Assert.Equal(HttpStatusCode.NoContent, logoutReply.StatusCode);
        Assert.Contains(logoutReply.Headers.GetValues("Set-Cookie"), value =>
            value.StartsWith("aurevix-admin-session=", StringComparison.OrdinalIgnoreCase)
            && value.Contains("; path=/api/auth/admin-session", StringComparison.OrdinalIgnoreCase)
        );

        using var replayRequest = new HttpRequestMessage(HttpMethod.Post, "/api/auth/admin-session");
        replayRequest.Headers.Add("X-Aurevix-Restore", "1");
        replayRequest.Headers.TryAddWithoutValidation("Cookie", cookie);
        using var replayReply = await restoreClient.SendAsync(replayRequest);
        Assert.Equal(HttpStatusCode.Unauthorized, replayReply.StatusCode);
    }

    [Fact]
    public async Task Admin_restore_requires_current_admin_authorization_and_a_valid_cookie_session()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var admin = await factory.CreateUserAsync("Admin");
        var adminLogin = await factory.LoginAsync(client, admin);
        using var authenticatedWithoutCookie = new HttpRequestMessage(HttpMethod.Post, "/api/auth/admin-session");
        authenticatedWithoutCookie.Headers.Authorization = new AuthenticationHeaderValue(
            "Bearer",
            adminLogin.AccessToken
        );
        authenticatedWithoutCookie.Headers.Add("X-Aurevix-Restore", "1");
        using var missingCookie = await client.SendAsync(authenticatedWithoutCookie);
        Assert.Equal(HttpStatusCode.Unauthorized, missingCookie.StatusCode);

        using var cookieWithoutRestoreHeader = new HttpRequestMessage(HttpMethod.Post, "/api/auth/admin-session");
        cookieWithoutRestoreHeader.Headers.Authorization = new AuthenticationHeaderValue(
            "Bearer",
            adminLogin.AccessToken
        );
        cookieWithoutRestoreHeader.Headers.TryAddWithoutValidation(
            "Cookie",
            $"aurevix-admin-session={adminLogin.AccessToken}"
        );
        using var missingRestoreHeader = await client.SendAsync(cookieWithoutRestoreHeader);
        Assert.Equal(HttpStatusCode.Unauthorized, missingRestoreHeader.StatusCode);

        using var bearerAndCookie = new HttpRequestMessage(HttpMethod.Post, "/api/auth/admin-session");
        bearerAndCookie.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminLogin.AccessToken);
        bearerAndCookie.Headers.Add("X-Aurevix-Restore", "1");
        bearerAndCookie.Headers.TryAddWithoutValidation("Cookie", $"aurevix-admin-session={adminLogin.AccessToken}");
        using var authorizationHeaderRejected = await client.SendAsync(bearerAndCookie);
        Assert.Equal(HttpStatusCode.Unauthorized, authorizationHeaderRejected.StatusCode);

        var user = await factory.CreateUserAsync("PurchasingManager");
        var login = await factory.LoginAsync(client, user);

        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/auth/admin-session");
        request.Headers.Add("X-Aurevix-Restore", "1");
        request.Headers.TryAddWithoutValidation("Cookie", $"aurevix-admin-session={login.AccessToken}");
        using var denied = await client.SendAsync(request);
        Assert.Equal(HttpStatusCode.Forbidden, denied.StatusCode);
    }

    [Theory]
    [InlineData("unknown")]
    [InlineData("wrong-password")]
    [InlineData("inactive")]
    [InlineData("locked")]
    [InlineData("mfa")]
    [InlineData("no-role")]
    public async Task Ineligible_login_is_generic_and_never_creates_a_session(string reason)
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var user = await factory.CreateUserAsync(reason == "no-role" ? null : "Admin");
        await factory.MutateAsync(
            async (database, users) =>
            {
                var stored = (await users.FindByIdAsync(user.Id))!;
                if (reason == "inactive")
                    stored.IsActive = false;
                if (reason == "locked")
                    stored.LockoutEnd = DateTimeOffset.UtcNow.AddMinutes(15);
                if (reason == "mfa")
                    stored.TwoFactorEnabled = true;
                await database.SaveChangesAsync();
            }
        );
        var response = await client.PostAsJsonAsync(
            "/api/auth/login",
            new
            {
                username = reason == "unknown" ? Guid.NewGuid().ToString() : user.UserName,
                password = reason == "wrong-password" ? "incorrect-test-input" : factory.Password,
            }
        );
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Equal("{\"message\":\"Invalid username or password.\"}", await response.Content.ReadAsStringAsync());
        using var database = new ApplicationDbContext(factory.DatabaseOptions);
        Assert.Empty(await database.AuthenticationSessions.ToListAsync());
    }

    [Fact]
    public async Task Identity_lockout_blocks_correct_password_and_success_resets_failed_count()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var user = await factory.CreateUserAsync();
        for (var attempt = 0; attempt < 5; attempt++)
            Assert.Equal(
                HttpStatusCode.Unauthorized,
                (
                    await client.PostAsJsonAsync(
                        "/api/auth/login",
                        new { username = user.UserName, password = "incorrect-test-input" }
                    )
                ).StatusCode
            );
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (
                await client.PostAsJsonAsync(
                    "/api/auth/login",
                    new { username = user.UserName, password = factory.Password }
                )
            ).StatusCode
        );
        await factory.MutateAsync(
            async (_, users) =>
            {
                var stored = (await users.FindByIdAsync(user.Id))!;
                Assert.True(await users.IsLockedOutAsync(stored));
                Assert.True((await users.SetLockoutEndDateAsync(stored, null)).Succeeded);
            }
        );
        await client.PostAsJsonAsync(
            "/api/auth/login",
            new { username = user.UserName, password = "incorrect-test-input" }
        );
        await factory.LoginAsync(client, user);
        using var database = new ApplicationDbContext(factory.DatabaseOptions);
        Assert.Equal(0, (await database.Users.SingleAsync()).AccessFailedCount);
    }

    [Theory]
    [InlineData("missing")]
    [InlineData("malformed")]
    [InlineData("signature")]
    [InlineData("issuer")]
    [InlineData("audience")]
    [InlineData("algorithm")]
    [InlineData("unsigned")]
    [InlineData("expired")]
    [InlineData("future")]
    [InlineData("no-expiry")]
    [InlineData("no-session")]
    [InlineData("wrong-session")]
    [InlineData("wrong-user")]
    public async Task Invalid_tokens_are_rejected_by_the_real_bearer_pipeline(string kind)
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var user = await factory.CreateUserAsync();
        var login = await factory.LoginAsync(client, user);
        if (kind != "missing")
            Authenticate(client, kind == "malformed" ? "invalid-token" : Rewrite(factory, login.AccessToken, kind));
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/auth/me")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/admin/access")).StatusCode);
    }

    private static string Rewrite(AuthenticationFactory factory, string original, string kind)
    {
        var claims = new JwtSecurityTokenHandler()
            .ReadJwtToken(original)
            .Claims.Where(claim => claim.Type is not "exp" and not "nbf" and not "iss" and not "aud")
            .Where(claim => kind != "no-session" || claim.Type != "sid")
            .Select(claim =>
                claim.Type == "sid" && kind == "wrong-session" ? new Claim("sid", new string('x', 43))
                : claim.Type == ClaimTypes.NameIdentifier && kind == "wrong-user"
                    ? new Claim(claim.Type, "another-user")
                : claim
            );
        var key =
            kind == "signature"
                ? Convert.ToBase64String(System.Security.Cryptography.RandomNumberGenerator.GetBytes(64))
                : factory.SigningKey;
        var credentials =
            kind == "unsigned"
                ? null
                : new SigningCredentials(
                    new SymmetricSecurityKey(Encoding.UTF8.GetBytes(key)),
                    kind == "algorithm" ? SecurityAlgorithms.HmacSha512 : SecurityAlgorithms.HmacSha256
                );
        var jwt = new JwtSecurityToken(
            kind == "issuer" ? "wrong-issuer" : AuthenticationFactory.Issuer,
            kind == "audience" ? "wrong-audience" : AuthenticationFactory.Audience,
            claims,
            notBefore: kind == "future" ? DateTime.UtcNow.AddHours(1) : DateTime.UtcNow.AddHours(-2),
            expires: kind == "no-expiry" ? null
                : kind == "expired" ? DateTime.UtcNow.AddHours(-1)
                : DateTime.UtcNow.AddHours(2),
            signingCredentials: credentials
        );
        return new JwtSecurityTokenHandler().WriteToken(jwt);
    }

    [Fact]
    public async Task Logout_revokes_only_current_session_and_jwt_replay_fails()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var user = await factory.CreateUserAsync();
        var first = await factory.LoginAsync(client, user);
        var second = await factory.LoginAsync(client, user);
        Authenticate(client, first.AccessToken);
        Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsync("/api/auth/logout", null)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/auth/me")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsync("/api/auth/logout", null)).StatusCode);
        Authenticate(client, second.AccessToken);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/auth/me")).StatusCode);
        using var database = new ApplicationDbContext(factory.DatabaseOptions);
        Assert.Single(
            await database.AuthenticationSessions.Where(session => session.RevokedAtUtc != null).ToListAsync()
        );
    }

    [Theory]
    [InlineData("revoked")]
    [InlineData("expired")]
    [InlineData("deactivated")]
    [InlineData("reactivated")]
    [InlineData("role-removed")]
    [InlineData("role-restored")]
    [InlineData("role-added")]
    [InlineData("role-renamed")]
    [InlineData("role-deleted")]
    [InlineData("password")]
    [InlineData("stamp")]
    [InlineData("mfa-enabled")]
    [InlineData("deleted")]
    public async Task Account_and_session_changes_invalidate_existing_jwts(string change)
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var user = await factory.CreateUserAsync();
        var login = await factory.LoginAsync(client, user);
        await factory.MutateAsync(
            async (database, users) =>
            {
                var stored = (await users.FindByIdAsync(user.Id))!;
                switch (change)
                {
                    case "revoked":
                        (await database.AuthenticationSessions.SingleAsync()).RevokedAtUtc = DateTimeOffset.UtcNow;
                        break;
                    case "expired":
                        (await database.AuthenticationSessions.SingleAsync()).ExpiresAtUtc =
                            DateTimeOffset.UtcNow.AddSeconds(-1);
                        break;
                    case "deactivated":
                    case "reactivated":
                        stored.IsActive = false;
                        await database.SaveChangesAsync();
                        if (change == "reactivated")
                            stored.IsActive = true;
                        break;
                    case "role-removed":
                    case "role-restored":
                        Assert.True((await users.RemoveFromRoleAsync(stored, "Admin")).Succeeded);
                        if (change == "role-restored")
                            Assert.True((await users.AddToRoleAsync(stored, "Admin")).Succeeded);
                        break;
                    case "role-added":
                        Assert.True((await users.AddToRoleAsync(stored, "Supplier")).Succeeded);
                        break;
                    case "role-renamed":
                        var role = await database.Roles.SingleAsync(item => item.Name == "Admin");
                        role.Name = "RenamedTestRole";
                        role.NormalizedName = "RENAMEDTESTROLE";
                        break;
                    case "role-deleted":
                        database.Roles.Remove(await database.Roles.SingleAsync(item => item.Name == "Admin"));
                        break;
                    case "password":
                        Assert.True(
                            (
                                await users.ChangePasswordAsync(stored, factory.Password, factory.Password + "2")
                            ).Succeeded
                        );
                        break;
                    case "stamp":
                        Assert.True((await users.UpdateSecurityStampAsync(stored)).Succeeded);
                        break;
                    case "mfa-enabled":
                        Assert.True((await users.SetTwoFactorEnabledAsync(stored, true)).Succeeded);
                        break;
                    case "deleted":
                        Assert.True((await users.DeleteAsync(stored)).Succeeded);
                        break;
                }
                await database.SaveChangesAsync();
            }
        );
        Authenticate(client, login.AccessToken);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/auth/me")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/admin/access")).StatusCode);
    }

    [Theory]
    [InlineData("BranchManager")]
    [InlineData("BranchStaff")]
    [InlineData("WarehouseManager")]
    [InlineData("WarehouseStaff")]
    [InlineData("PurchasingManager")]
    [InlineData("Supplier")]
    public async Task Existing_non_admin_roles_can_authenticate_but_cannot_access_admin(string role)
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var user = await factory.CreateUserAsync(role);
        Authenticate(client, (await factory.LoginAsync(client, user)).AccessToken);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/auth/me")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/admin/access")).StatusCode);
        if (role == "PurchasingManager")
            Assert.Equal(HttpStatusCode.NoContent, (await client.GetAsync("/test/purchasing-access")).StatusCode);
    }

    [Fact]
    public async Task Admin_does_not_implicitly_grant_another_modules_role()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var user = await factory.CreateUserAsync();
        Authenticate(client, (await factory.LoginAsync(client, user)).AccessToken);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/test/purchasing-access")).StatusCode);
    }

    [Fact]
    public async Task Login_rate_limit_rejects_the_eleventh_attempt_with_retry_after()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        for (var attempt = 0; attempt < 10; attempt++)
            Assert.Equal(
                HttpStatusCode.Unauthorized,
                (
                    await client.PostAsJsonAsync(
                        "/api/auth/login",
                        new { username = Guid.NewGuid().ToString(), password = "incorrect-test-input" }
                    )
                ).StatusCode
            );
        var response = await client.PostAsJsonAsync(
            "/api/auth/login",
            new { username = Guid.NewGuid().ToString(), password = "incorrect-test-input" }
        );
        Assert.Equal(HttpStatusCode.TooManyRequests, response.StatusCode);
        Assert.NotNull(response.Headers.RetryAfter);
        var body = await response.Content.ReadAsStringAsync();
        Assert.Contains("Too many requests. Please wait and try again.", body);
        Assert.DoesNotContain("accessToken", body);
    }

    [Fact]
    public async Task Database_outage_cannot_fabricate_a_valid_session()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var user = await factory.CreateUserAsync();
        Authenticate(client, (await factory.LoginAsync(client, user)).AccessToken);
        factory.FailDatabaseReads = true;
        var response = await client.GetAsync("/api/auth/me");
        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        Assert.DoesNotContain("Simulated test database outage", await response.Content.ReadAsStringAsync());
        Assert.Equal(HttpStatusCode.InternalServerError, (await client.GetAsync("/api/admin/access")).StatusCode);
        client.DefaultRequestHeaders.Authorization = null;
        var login = await client.PostAsJsonAsync(
            "/api/auth/login",
            new { username = user.UserName, password = factory.Password }
        );
        Assert.Equal(HttpStatusCode.InternalServerError, login.StatusCode);
        Assert.DoesNotContain("accessToken", await login.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Signed_role_claims_cannot_override_current_database_roles()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var user = await factory.CreateUserAsync("Supplier");
        var login = await factory.LoginAsync(client, user);
        var original = new JwtSecurityTokenHandler().ReadJwtToken(login.AccessToken);
        var claims = original
            .Claims.Where(claim => claim.Type is not "exp" and not "nbf" and not "iss" and not "aud")
            .Where(claim => claim.Type != ClaimTypes.Role)
            .Append(new Claim(ClaimTypes.Role, "Admin"));
        var token = new JwtSecurityToken(
            AuthenticationFactory.Issuer,
            AuthenticationFactory.Audience,
            claims,
            expires: original.ValidTo,
            signingCredentials: new SigningCredentials(
                new SymmetricSecurityKey(Encoding.UTF8.GetBytes(factory.SigningKey)),
                SecurityAlgorithms.HmacSha256
            )
        );
        Authenticate(client, new JwtSecurityTokenHandler().WriteToken(token));
        var me = await client.GetFromJsonAsync<AuthenticatedUser>("/api/auth/me");
        Assert.Equal(new[] { "Supplier" }, me!.Roles);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/admin/access")).StatusCode);
    }

    [Fact]
    public async Task Anonymous_logout_is_rejected_and_model_matches_PostgreSQL_snapshot()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsync("/api/auth/logout", null)).StatusCode);
        using var database = new ApplicationDbContext(
            new DbContextOptionsBuilder<ApplicationDbContext>().UseNpgsql("Host=localhost;Database=design_only").Options
        );
        Assert.False(database.Database.HasPendingModelChanges());
        Assert.Equal(
            new[]
            {
                "20261022070211_InitialIdentity",
                "20261127043020_AuthenticationSessions",
                "20261128070000_AddAdminAccountFullName",
                "20261129091412_AuthenticationAuditEvents",
                "20261130202858_AdminProvisioningAndRecovery",
                "20261203044912_AdminMasterData",
                "20261204080609_PurchasingDraftOrders",
                "20261204122613_PurchasingDraftRevisionHistory",
                "20261204134651_PurchasingQuotationCapture",
                "20261204150612_PurchasingUserPreferences",
                "20261208192735_AddBranchWorkspace",
                "20261210174814_AddBranchManagerEmployment",
                "20261212063036_RequireAccountSetup",
                "20261212065520_WarehouseRealModeIntegration",
                "20261212070306_AddWarehouseProfilePreferences",
                "20261212073520_AddWarehouseCrossModuleReportsAndSync",
                "20261212081220_AddWarehouseSupplyAdjustmentsAndSopChecklist",
                "20261213154758_IntegrateAdminUsersAndRolePermissions",
                "20261215114805_PurchasingSharedPrivateChat",
                "20261215122902_AddSupplierPortal",
                "20261216110108_AddPurchasingEmailOutbox",
                "20261216113624_SupplierProductOffers",
                "20261217021000_AddSharedChatClearCursor",
                "20261220093824_SupplierDeliveryNotes",
                "20261220113207_SupplierProposalLines",
                "20261220123656_SupplierLowStockOpportunities",
                "20261226051426_AddWarehouseOperationalTables",
                "20261226173536_AddWarehouseStaffDutySchedules",
                "20261227052456_AddBranchRequestHistory",
            },
            database.Database.GetMigrations()
        );
    }

    [Fact]
    public async Task Multiple_roles_are_preserved_and_a_failed_attempt_does_not_revoke_a_valid_session()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var user = await factory.CreateUserAsync();
        await factory.MutateAsync(
            async (_, users) =>
                Assert.True(
                    (await users.AddToRoleAsync((await users.FindByIdAsync(user.Id))!, "PurchasingManager")).Succeeded
                )
        );
        var login = await factory.LoginAsync(client, user);
        Assert.Equal(new[] { "Admin", "PurchasingManager" }, login.User.Roles.OrderBy(role => role));
        await client.PostAsJsonAsync(
            "/api/auth/login",
            new { username = user.UserName, password = "incorrect-test-input" }
        );
        Authenticate(client, login.AccessToken);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/auth/me")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await client.GetAsync("/test/purchasing-access")).StatusCode);
    }

    [Fact]
    public async Task Synchronous_account_updates_also_permanently_revoke_sessions()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var user = await factory.CreateUserAsync();
        var login = await factory.LoginAsync(client, user);
        using (var database = new ApplicationDbContext(factory.DatabaseOptions))
        {
            var stored = await database.Users.SingleAsync();
            stored.IsActive = false;
            database.SaveChanges();
            stored.IsActive = true;
            database.SaveChanges();
        }
        Authenticate(client, login.AccessToken);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/auth/me")).StatusCode);
    }

    [PostgresFact]
    public async Task PostgreSQL_upgrade_preserves_existing_users_and_defaults_them_active()
    {
        using var factory = new AuthenticationFactory(postgres: true, initialMigrationOnly: true);
        using var database = new ApplicationDbContext(factory.DatabaseOptions);
        var id = Guid.NewGuid().ToString();
        await database.Database.ExecuteSqlInterpolatedAsync(
            $"""
            INSERT INTO "AspNetUsers" ("Id", "UserName", "NormalizedUserName", "EmailConfirmed",
                "PhoneNumberConfirmed", "TwoFactorEnabled", "LockoutEnabled", "AccessFailedCount")
            VALUES ({id}, 'upgrade-test', 'UPGRADE-TEST', false, false, false, true, 0)
            """
        );
        await database.GetService<IMigrator>().MigrateAsync("20261129091412_AuthenticationAuditEvents");
        Assert.True(await database.Users.Where(user => user.Id == id).Select(user => user.IsActive).SingleAsync());
        Assert.Empty(await database.AuthenticationSessions.ToListAsync());
        Assert.Null(await database.Users.Where(user => user.Id == id).Select(user => user.FullName).SingleAsync());
        var fullNameColumn = await database
            .Database.SqlQuery<string>(
                $"""
                SELECT data_type || ':' || is_nullable || ':' || character_maximum_length
                AS "Value" FROM information_schema.columns
                WHERE table_name = 'AspNetUsers' AND column_name = 'FullName'
                """
            )
            .SingleAsync();
        Assert.Equal("character varying:YES:120", fullNameColumn);
        // Project only columns present at this historical migration.
        await database
            .Users.Where(user => user.Id == id)
            .ExecuteUpdateAsync(set => set.SetProperty(user => user.FullName, "Pre-audit account"));
        var sessionId = new string('A', 64);
        database.AuthenticationSessions.Add(
            new AuthenticationSession
            {
                Id = sessionId,
                UserId = id,
                SecurityStampHash = new string('B', 64),
                RolesHash = new string('C', 64),
                CreatedAtUtc = DateTimeOffset.UtcNow,
                ExpiresAtUtc = DateTimeOffset.UtcNow.AddMinutes(30),
            }
        );
        database.AuditEvents.Add(
            new AuditEvent
            {
                Id = Guid.NewGuid(),
                OccurredAtUtc = DateTime.UtcNow,
                Code = "LoginSucceeded",
                Category = "accounts",
                Outcome = "succeeded",
                ActorUserId = id,
                ActorDisplay = "upgrade-test",
                ActorRoles = "Admin",
                CorrelationId = Guid.NewGuid().ToString("N"),
            }
        );
        await database.SaveChangesAsync();
        await database.GetService<IMigrator>().MigrateAsync("20261130202858_AdminProvisioningAndRecovery");
        var challengeId = Guid.NewGuid();
        var ticketId = Guid.NewGuid();
        var now = DateTimeOffset.UtcNow;
        database.VerificationChallenges.Add(
            new VerificationChallenge
            {
                Id = challengeId,
                UserId = id,
                Purpose = VerificationPurpose.PasswordRecovery,
                NormalizedEmail = "UPGRADE-TEST@EXAMPLE.TEST",
                CodeDigest = new string('D', 64),
                CreatedAtUtc = now,
                ExpiresAtUtc = now.AddMinutes(10),
                DeliveryStatus = "Sent",
            }
        );
        database.PasswordResetTickets.Add(
            new PasswordResetTicket
            {
                Id = ticketId,
                UserId = id,
                TicketDigest = new string('E', 64),
                NormalizedEmail = "UPGRADE-TEST@EXAMPLE.TEST",
                CreatedAtUtc = now,
                ExpiresAtUtc = now.AddMinutes(10),
            }
        );
        await database.SaveChangesAsync();
        await database.GetService<IMigrator>().MigrateAsync("20261203044912_AdminMasterData");
        var phaseOneLocation = new Location
        {
            Id = Guid.NewGuid(),
            Code = "PH1-" + Guid.NewGuid().ToString("N")[..8],
            Name = "Phase One Preserved Location",
            Type = "Branch",
            Status = "Active",
        };
        phaseOneLocation.NormalizedCode = phaseOneLocation.Code;
        phaseOneLocation.NormalizedName = phaseOneLocation.Name.ToUpperInvariant();
        var category = new Category
        {
            Id = Guid.NewGuid(),
            Name = "Preserved Category",
            NormalizedName = "PRESERVED CATEGORY",
            Code = "KEEP-CAT",
            NormalizedCode = "KEEP-CAT",
        };
        var unit = new Unit
        {
            Id = Guid.NewGuid(),
            Name = "Preserved Unit",
            NormalizedName = "PRESERVED UNIT",
            Code = "KEEP-UNIT",
            NormalizedCode = "KEEP-UNIT",
            MeasurementType = "Count",
            Conversion = "Each",
        };
        var product = new Product
        {
            Id = Guid.NewGuid(),
            Name = "Preserved Product",
            CategoryId = category.Id,
            Category = category,
            BaseUnitId = unit.Id,
            BaseUnit = unit,
            Packaging = "Each",
        };
        database.Locations.Add(phaseOneLocation);
        database.Products.Add(product);
        await database.SaveChangesAsync();
        var latestMainMigration = "20261212063036_RequireAccountSetup";
        await database.GetService<IMigrator>().MigrateAsync(latestMainMigration);
        var branchUserId = Guid.NewGuid().ToString("N");
        var branchLocation = new Location
        {
            Id = Guid.NewGuid(),
            Code = "KEEP-BR-" + Guid.NewGuid().ToString("N")[..8],
            NormalizedCode = "KEEP-BR-" + Guid.NewGuid().ToString("N")[..8],
            Name = "Preserved Branch",
            NormalizedName = "PRESERVED BRANCH",
            Type = "Branch",
            Status = "Active",
        };
        branchLocation.NormalizedCode = branchLocation.Code;
        var warehouse = new Location
        {
            Id = Guid.NewGuid(),
            Code = "KEEP-WH-" + Guid.NewGuid().ToString("N")[..8],
            Name = "Preserved Warehouse",
            Type = "Warehouse",
            Status = "Active",
        };
        warehouse.NormalizedCode = warehouse.Code;
        warehouse.NormalizedName = warehouse.Name.ToUpperInvariant();
        var branchUser = new ApplicationUser
        {
            Id = branchUserId,
            UserName = "preserved-branch-user",
            NormalizedUserName = "PRESERVED-BRANCH-USER",
            FullName = "Preserved Branch User",
            IsActive = true,
        };
        var sku = new ProductSku
        {
            Id = Guid.NewGuid(),
            ProductId = product.Id,
            Sku = "KEEP-SKU",
            NormalizedSku = "KEEP-SKU",
        };
        var order = new PurchaseOrder
        {
            Id = Guid.NewGuid(),
            Reference = "KEEP-" + Guid.NewGuid().ToString("N")[..12].ToUpperInvariant(),
            SupplierId = "preserved-supplier",
            SupplierNameSnapshot = "Preserved Supplier",
            WarehouseId = warehouse.Id.ToString(),
            WarehouseNameSnapshot = warehouse.Name,
            CreatedByUserId = id,
            CreatedAtUtc = now,
            UpdatedAtUtc = now,
            Lines =
            [
                new PurchaseOrderLine
                {
                    Id = Guid.NewGuid(),
                    ProductId = product.Id.ToString(),
                    ProductCodeSnapshot = "KEEP-SKU",
                    ProductNameSnapshot = product.Name,
                    UnitSnapshot = unit.Name,
                    Quantity = 4,
                },
            ],
        };
        await database.Database.ExecuteSqlInterpolatedAsync(
            $"""
            INSERT INTO "AspNetUsers" ("Id", "UserName", "NormalizedUserName", "EmailConfirmed",
                "PhoneNumberConfirmed", "TwoFactorEnabled", "LockoutEnabled", "AccessFailedCount", "FullName", "IsActive", "AccountSetup")
            VALUES ({branchUser.Id}, {branchUser.UserName}, {branchUser.NormalizedUserName}, false,
                false, false, true, 0, {branchUser.FullName}, true, 0)
            """
        );
        database.Locations.AddRange(branchLocation, warehouse);
        database.BranchMembers.Add(new BranchMember { UserId = branchUserId, LocationId = branchLocation.Id });
        database
            .Set<BranchManagerEmployment>()
            .Add(
                new BranchManagerEmployment
                {
                    UserId = branchUserId,
                    WarehouseId = warehouse.Id,
                    JoinedDate = new DateOnly(2021, 4, 2),
                    EmployeeId = "KEEP-EMP-7",
                    EmploymentType = "Permanent",
                }
            );
        database.ProductSkus.Add(sku);
        database.BranchStocks.Add(
            new BranchStock
            {
                LocationId = branchLocation.Id,
                ProductSkuId = sku.Id,
                ProductSku = sku,
                Quantity = 9,
                Threshold = 2,
                Version = Guid.NewGuid(),
            }
        );
        database.PurchaseOrders.Add(order);
        await database.SaveChangesAsync();
        await database.GetService<IMigrator>().MigrateAsync();
        database.ChangeTracker.Clear();
        Assert.Equal("Pre-audit account", (await database.Users.SingleAsync(user => user.Id == id)).FullName);
        Assert.Equal(sessionId, (await database.AuthenticationSessions.SingleAsync()).Id);
        Assert.Equal("LoginSucceeded", (await database.AuditEvents.SingleAsync()).Code);
        Assert.Equal(
            AccountSetupState.Complete,
            (await database.Users.SingleAsync(user => user.Id == id)).AccountSetup
        );
        Assert.Equal(challengeId, (await database.VerificationChallenges.SingleAsync()).Id);
        Assert.Equal(ticketId, (await database.PasswordResetTickets.SingleAsync()).Id);
        Assert.Equal(
            "Phase One Preserved Location",
            await database
                .Locations.Where(item => item.Id == phaseOneLocation.Id)
                .Select(item => item.Name)
                .SingleAsync()
        );
        Assert.True(
            await database.BranchMembers.AnyAsync(item =>
                item.UserId == branchUserId && item.LocationId == branchLocation.Id
            )
        );
        Assert.Equal(
            "KEEP-EMP-7",
            await database
                .Set<BranchManagerEmployment>()
                .Where(item => item.UserId == branchUserId)
                .Select(item => item.EmployeeId)
                .SingleAsync()
        );
        Assert.Equal(
            "Preserved Product",
            await database.Products.Where(item => item.Id == product.Id).Select(item => item.Name).SingleAsync()
        );
        Assert.Equal(
            9,
            await database
                .BranchStocks.Where(item => item.LocationId == branchLocation.Id)
                .Select(item => item.Quantity)
                .SingleAsync()
        );
        Assert.Equal(
            order.Reference,
            await database
                .PurchaseOrders.Where(item => item.Id == order.Id)
                .Select(item => item.Reference)
                .SingleAsync()
        );
        Assert.False(await database.UserLocationAssignments.AnyAsync());
        Assert.False(await database.RolePermissionSettings.AnyAsync());
        factory.Dispose();
        Assert.Null(factory.CleanupFailure);
        Assert.False(factory.DisposableDatabaseExists());
    }

    [PostgresFact]
    public async Task PostgreSQL_migrations_login_logout_and_replay()
    {
        using var factory = new AuthenticationFactory(postgres: true);
        using var client = factory.NewClient();
        var user = await factory.CreateUserAsync();
        Authenticate(client, (await factory.LoginAsync(client, user)).AccessToken);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/auth/me")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsync("/api/auth/logout", null)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/auth/me")).StatusCode);
        using var database = new ApplicationDbContext(factory.DatabaseOptions);
        Assert.False(database.Database.HasPendingModelChanges());
        Assert.Equal(database.Database.GetMigrations(), await database.Database.GetAppliedMigrationsAsync());
        var schemaColumns = await database
            .Database.SqlQuery<string>(
                $"""
                SELECT table_name || '.' || column_name || ':' || character_maximum_length AS "Value"
                FROM information_schema.columns
                WHERE table_schema = current_schema() AND
                    (table_name, column_name) IN (('AuditEvents', 'ChangedFields'), ('Locations', 'Address'), ('Units', 'Conversion'))
                """
            )
            .ToListAsync();
        Assert.Contains("AuditEvents.ChangedFields:256", schemaColumns);
        Assert.Contains("Locations.Address:300", schemaColumns);
        Assert.Contains("Units.Conversion:160", schemaColumns);
        var uniqueIndexes = await database
            .Database.SqlQuery<string>(
                $"""
                SELECT indexname AS "Value" FROM pg_indexes
                WHERE schemaname = current_schema() AND tablename IN ('Locations', 'Categories', 'Brands', 'Units', 'ProductSkus', 'ProductVariants')
                    AND indexdef LIKE 'CREATE UNIQUE INDEX%'
                """
            )
            .ToListAsync();
        foreach (
            var name in new[]
            {
                "IX_Locations_NormalizedCode",
                "IX_Locations_NormalizedName",
                "IX_Categories_NormalizedCode",
                "IX_Categories_NormalizedName",
                "IX_Brands_NormalizedCode",
                "IX_Brands_NormalizedName",
                "IX_Units_NormalizedCode",
                "IX_Units_NormalizedName",
                "IX_ProductSkus_NormalizedSku",
                "IX_ProductVariants_ProductId_NormalizedSize",
            }
        )
            Assert.Contains(name, uniqueIndexes);
        var foreignKeys = await database
            .Database.SqlQuery<string>(
                $"""
                SELECT constraint_name AS "Value" FROM information_schema.table_constraints
                WHERE constraint_schema = current_schema() AND constraint_type = 'FOREIGN KEY'
                    AND table_name IN ('Locations', 'Products', 'ProductVariants', 'ProductSkus')
                """
            )
            .ToListAsync();
        foreach (
            var name in new[]
            {
                "FK_Locations_Locations_ParentLocationId",
                "FK_Products_Categories_CategoryId",
                "FK_Products_Brands_BrandId",
                "FK_Products_Units_BaseUnitId",
                "FK_ProductVariants_Products_ProductId",
                "FK_ProductSkus_Products_ProductId",
                "FK_ProductSkus_ProductVariants_VariantId_ProductId",
            }
        )
            Assert.Contains(name, foreignKeys);
        factory.Dispose();
        Assert.Null(factory.CleanupFailure);
        Assert.False(factory.DisposableDatabaseExists());
    }
}
