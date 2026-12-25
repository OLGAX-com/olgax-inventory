using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class AuthenticationAuditTests
{
    [Fact]
    public Task Isolated_audit_records_outcomes_and_excludes_secrets() => VerifyEventsAsync(false);

    [PostgresFact]
    public Task PostgreSQL_audit_records_outcomes_and_excludes_secrets() => VerifyEventsAsync(true);

    [Fact]
    public Task Isolated_audit_failure_rolls_back_changes_but_logout_revokes() => VerifyRollbackAsync(false);

    [PostgresFact]
    public Task PostgreSQL_audit_failure_rolls_back_changes_but_logout_revokes() => VerifyRollbackAsync(true);

    private static async Task VerifyEventsAsync(bool postgres)
    {
        using var factory = new AuthenticationFactory(postgres);
        using var admin = factory.NewClient();
        using var supplier = factory.NewClient();
        using var anonymous = factory.NewClient();
        var administrator = await factory.CreateUserAsync();
        var supplierUser = await factory.CreateUserAsync("Supplier");
        var mfa = await factory.CreateUserAsync();
        var locked = await factory.CreateUserAsync();
        await factory.MutateAsync(
            async (_, users) =>
                Assert.True(
                    (await users.SetTwoFactorEnabledAsync((await users.FindByIdAsync(mfa.Id))!, true)).Succeeded
                )
        );

        var unknown = $"unknown-{Guid.NewGuid():N}";
        var wrong = $"incorrect-{Guid.NewGuid():N}";
        var unknownResponse = await Login(anonymous, unknown, wrong);
        Assert.Equal(HttpStatusCode.Unauthorized, unknownResponse.StatusCode);
        var mfaResponse = await Login(anonymous, mfa.UserName!, factory.Password);
        Assert.Equal(HttpStatusCode.Unauthorized, mfaResponse.StatusCode);
        Assert.Equal(await unknownResponse.Content.ReadAsStringAsync(), await mfaResponse.Content.ReadAsStringAsync());
        for (var attempt = 0; attempt < 6; attempt++)
            Assert.Equal(HttpStatusCode.Unauthorized, (await Login(anonymous, locked.UserName!, wrong)).StatusCode);

        var adminLogin = await factory.LoginAsync(admin, administrator);
        var supplierLogin = await factory.LoginAsync(supplier, supplierUser);
        Authenticate(admin, adminLogin.AccessToken);
        Authenticate(supplier, supplierLogin.AccessToken);
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.GetAsync("/api/admin/audit-events")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await supplier.GetAsync("/api/admin/audit-events")).StatusCode);

        var fullName = $"Private name {Guid.NewGuid():N}";
        const string phoneNumber = "+94 77 555 0101";
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (
                await admin.PutAsJsonAsync(
                    "/api/admin/account-settings/profile",
                    new { fullName, phoneNumber = "invalid" }
                )
            ).StatusCode
        );
        for (var request = 0; request < 2; request++)
            Assert.Equal(
                HttpStatusCode.NoContent,
                (
                    await admin.PutAsJsonAsync("/api/admin/account-settings/profile", new { fullName, phoneNumber })
                ).StatusCode
            );

        var replacement = $"Bb8!{Guid.NewGuid():N}";
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (
                await supplier.PostAsJsonAsync(
                    "/api/auth/change-password",
                    new { currentPassword = wrong, newPassword = replacement }
                )
            ).StatusCode
        );

        var defaultResponse = await admin.GetAsync("/api/admin/audit-events");
        Assert.Equal(HttpStatusCode.OK, defaultResponse.StatusCode);
        Assert.True(defaultResponse.Headers.CacheControl?.NoStore);
        var firstPage = (await defaultResponse.Content.ReadFromJsonAsync<AuditPage>())!;
        Assert.Equal(5, firstPage.PageSize);
        Assert.Equal(5, firstPage.Items.Count);
        Assert.True(
            firstPage
                .Items.Zip(firstPage.Items.Skip(1))
                .All(pair => pair.First.OccurredAtUtc >= pair.Second.OccurredAtUtc)
        );
        var secondPage = (
            await admin.GetFromJsonAsync<AuditPage>(
                $"/api/admin/audit-events?page=2&asOfUtc={Uri.EscapeDataString(firstPage.AsOfUtc.ToString("O"))}"
            )
        )!;
        Assert.Equal(firstPage.Total, secondPage.Total);
        Assert.Empty(firstPage.Items.Select(item => item.Id).Intersect(secondPage.Items.Select(item => item.Id)));
        var filtered = (
            await admin.GetFromJsonAsync<AuditPage>(
                "/api/admin/audit-events?category=accounts&period=24h&search=PROFILE%20updated"
            )
        )!;
        var profile = Assert.Single(filtered.Items);
        Assert.Equal("succeeded", profile.Outcome);
        var details = (await admin.GetFromJsonAsync<AuditEventDetails>($"/api/admin/audit-events/{profile.Id}"))!;
        Assert.Equal(new[] { "fullName", "phoneNumber" }, details.ChangedFields);
        Assert.Equal(
            HttpStatusCode.Forbidden,
            (await supplier.GetAsync($"/api/admin/audit-events/{profile.Id}")).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (await admin.GetAsync("/api/admin/audit-events?pageSize=51")).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (await admin.GetAsync("/api/admin/audit-events?period=invalid")).StatusCode
        );
        Assert.Empty((await admin.GetFromJsonAsync<AuditPage>("/api/admin/audit-events?category=inventory"))!.Items);
        Assert.Equal(
            HttpStatusCode.NotFound,
            (await admin.GetAsync($"/api/admin/audit-events/{Guid.NewGuid()}")).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.MethodNotAllowed,
            (await admin.PostAsync("/api/admin/audit-events", null)).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.MethodNotAllowed,
            (await admin.DeleteAsync($"/api/admin/audit-events/{profile.Id}")).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.NoContent,
            (
                await supplier.PostAsJsonAsync(
                    "/api/auth/change-password",
                    new { currentPassword = factory.Password, newPassword = replacement }
                )
            ).StatusCode
        );
        Assert.Equal(HttpStatusCode.Unauthorized, (await supplier.GetAsync("/api/auth/me")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await admin.PostAsync("/api/auth/logout", null)).StatusCode);

        await using var database = new ApplicationDbContext(factory.DatabaseOptions);
        var events = await database.AuditEvents.AsNoTracking().ToListAsync();
        Assert.Single(events, item =>
            item.Code == "AccountLocked" && item.ActorUserId == null && item.TargetId == locked.Id
        );
        Assert.Single(events, item =>
            item.Code == "MfaRequired"
            && item.Outcome == "rejected"
            && item.ActorUserId == null
            && item.TargetId == mfa.Id
        );
        Assert.Single(events, item => item.Code == "LogoutSucceeded" && item.ActorUserId == administrator.Id);
        Assert.Single(events, item => item.Code == "ProfileUpdated");
        Assert.Single(events, item => item.Code == "PasswordChanged" && item.ActorRoles == "Supplier");
        Assert.Contains(events, item => item.Code == "AdminAccessDenied" && item.Outcome == "denied");
        Assert.All(events.Where(item => item.Code == "LoginRejected"), item =>
        {
            Assert.Null(item.ActorUserId);
            Assert.Equal("Unknown", item.ActorDisplay);
            Assert.Null(item.TargetId);
        });
        var serialized = JsonSerializer.Serialize(events);
        foreach (
            var secret in new[]
            {
                unknown,
                wrong,
                factory.Password,
                replacement,
                adminLogin.AccessToken,
                supplierLogin.AccessToken,
                fullName,
                phoneNumber,
                factory.SigningKey,
                locked.UserName!,
                mfa.UserName!,
            }
        )
            Assert.DoesNotContain(secret, serialized);
    }

    [Fact]
    public async Task Audit_read_throttle_and_rejection_budget_bound_denial_writes()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var supplier = await factory.CreateUserAsync("Supplier");
        Authenticate(client, (await factory.LoginAsync(client, supplier)).AccessToken);
        for (var attempt = 0; attempt < 120; attempt++)
            Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/admin/audit-events")).StatusCode);

        using var throttled = await client.GetAsync("/api/admin/audit-events");
        Assert.Equal(HttpStatusCode.TooManyRequests, throttled.StatusCode);
        Assert.NotNull(throttled.Headers.RetryAfter);
        Assert.True(throttled.Headers.CacheControl?.NoStore);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/admin/access")).StatusCode);

        await using var database = new ApplicationDbContext(factory.DatabaseOptions);
        Assert.Equal(120, await database.AuditEvents.CountAsync(item => item.Code == "AdminAccessDenied"));
    }

    private static async Task VerifyRollbackAsync(bool postgres)
    {
        using var factory = new AuthenticationFactory(postgres);
        using var client = factory.NewClient();
        var admin = await factory.CreateUserAsync();
        var session = await factory.LoginAsync(client, admin);
        Authenticate(client, session.AccessToken);
        factory.FailAuditWrites = true;
        using var second = factory.NewClient();
        var failedLogin = await Login(second, admin.UserName!, factory.Password);
        Assert.Equal(HttpStatusCode.ServiceUnavailable, failedLogin.StatusCode);
        Assert.DoesNotContain("accessToken", await failedLogin.Content.ReadAsStringAsync());
        Assert.Equal(HttpStatusCode.Unauthorized, (await Login(second, "unknown", "wrong")).StatusCode);
        Assert.Equal(
            HttpStatusCode.ServiceUnavailable,
            (
                await client.PutAsJsonAsync(
                    "/api/admin/account-settings/profile",
                    new { fullName = "Rolled back", phoneNumber = "" }
                )
            ).StatusCode
        );
        var replacement = $"Bb8!{Guid.NewGuid():N}";
        Assert.Equal(
            HttpStatusCode.ServiceUnavailable,
            (
                await client.PostAsJsonAsync(
                    "/api/auth/change-password",
                    new { currentPassword = factory.Password, newPassword = replacement }
                )
            ).StatusCode
        );
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/auth/me")).StatusCode);
        await using var database = new ApplicationDbContext(factory.DatabaseOptions);
        var stored = await database.Users.AsNoTracking().SingleAsync();
        Assert.Null(stored.FullName);
        Assert.Equal(admin.SecurityStamp, stored.SecurityStamp);
        Assert.Equal(admin.PasswordHash, stored.PasswordHash);
        Assert.Single(await database.AuditEvents.ToListAsync());
        Assert.Null((await database.AuthenticationSessions.AsNoTracking().SingleAsync()).RevokedAtUtc);
        Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsync("/api/auth/logout", null)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/auth/me")).StatusCode);
        Assert.NotNull((await database.AuthenticationSessions.AsNoTracking().SingleAsync()).RevokedAtUtc);
        Assert.Single(await database.AuditEvents.ToListAsync());
    }

    private static Task<HttpResponseMessage> Login(HttpClient client, string username, string password) =>
        client.PostAsJsonAsync("/api/auth/login", new { username, password });

    private static void Authenticate(HttpClient client, string token) =>
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
}
