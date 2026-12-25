using System.Net;
using System.Net.Http.Headers;
using System.Text.Json;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Admin.MasterData;
using Aurevix.Api.Modules.Purchasing.Orders;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class AdminDashboardTests
{
    private static void Authenticate(HttpClient client, string token) =>
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);

    [PostgresFact]
    public async Task PostgreSQL_dashboard_aggregates_active_records_orders_audit_and_does_not_write()
    {
        using var factory = new AuthenticationFactory(postgres: true);
        var admin = await factory.CreateUserAsync("Admin");
        var inactiveUser = await factory.CreateUserAsync("WarehouseStaff");
        using var client = factory.NewClient();
        Authenticate(client, (await factory.LoginAsync(client, admin)).AccessToken);

        await factory.MutateAsync(
            async (database, users) =>
            {
                var stored = (await users.FindByIdAsync(inactiveUser.Id))!;
                stored.IsActive = false;
                await database.SaveChangesAsync();

                // Keep only controlled event timestamps so login auditing does not obscure ordering assertions.
                database.AuditEvents.RemoveRange(await database.AuditEvents.ToListAsync());

                var categoryId = Guid.NewGuid();
                var unitId = Guid.NewGuid();
                database.Categories.Add(
                    new Category
                    {
                        Id = categoryId,
                        Name = "Test category",
                        NormalizedName = "TEST CATEGORY",
                        Code = "A02TEST",
                        NormalizedCode = "A02TEST",
                    }
                );
                database.Units.Add(
                    new Unit
                    {
                        Id = unitId,
                        Name = "Test unit",
                        NormalizedName = "TEST UNIT",
                        Code = "A02U",
                        NormalizedCode = "A02U",
                    }
                );
                database.Products.Add(
                    new Product
                    {
                        Id = Guid.NewGuid(),
                        Name = "A02 test product",
                        CategoryId = categoryId,
                        BaseUnitId = unitId,
                        Packaging = "Unit",
                        Status = "Active",
                    }
                );

                AddLocation(database, "BR-A02-01", "Branch", "Active");
                AddLocation(database, "BR-A02-02", "Branch", "Inactive");
                AddLocation(database, "WH-A02-01", "Warehouse", "Active");
                AddLocation(database, "WH-A02-02", "Warehouse", "Planned");

                var now = DateTimeOffset.UtcNow;
                database.PurchaseOrders.AddRange(
                    CreateDraftOrder(admin.Id, "A02-PO-01", now),
                    CreateDraftOrder(admin.Id, "A02-PO-02", now)
                );

                var common = now.UtcDateTime.AddMinutes(-5);
                AddAudit(
                    database,
                    Guid.Parse("00000000-0000-0000-0000-000000000001"),
                    common,
                    "LoginSucceeded",
                    "accounts",
                    "succeeded",
                    admin.Id
                );
                AddAudit(
                    database,
                    Guid.Parse("00000000-0000-0000-0000-000000000002"),
                    common,
                    "LoginSucceeded",
                    "accounts",
                    "succeeded",
                    admin.Id
                );
                AddAudit(
                    database,
                    Guid.Parse("00000000-0000-0000-0000-000000000003"),
                    now.UtcDateTime.AddMinutes(-4),
                    "PasswordChanged",
                    "accounts",
                    "succeeded",
                    admin.Id
                );
                AddAudit(
                    database,
                    Guid.Parse("00000000-0000-0000-0000-000000000004"),
                    now.UtcDateTime.AddMinutes(-3),
                    "ProfileUpdated",
                    "accounts",
                    "succeeded",
                    admin.Id
                );
                AddAudit(
                    database,
                    Guid.Parse("00000000-0000-0000-0000-000000000005"),
                    now.UtcDateTime.AddMinutes(-2),
                    "InternalUserEmailExposed",
                    "private-category",
                    "private-outcome",
                    admin.Id
                );
                AddAudit(
                    database,
                    Guid.Parse("00000000-0000-0000-0000-000000000006"),
                    now.UtcDateTime.AddMinutes(-1),
                    "LogoutSucceeded",
                    "accounts",
                    "succeeded",
                    admin.Id
                );
                AddAudit(
                    database,
                    Guid.Parse("00000000-0000-0000-0000-000000000007"),
                    now.UtcDateTime,
                    "EmailVerified",
                    "accounts",
                    "succeeded",
                    admin.Id
                );
                await database.SaveChangesAsync();
            }
        );

        long auditBefore;
        using (var database = new ApplicationDbContext(factory.DatabaseOptions))
            auditBefore = await database.AuditEvents.LongCountAsync();

        using var response = await client.GetAsync("/api/admin/dashboard");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var root = json.RootElement;
        Assert.Equal(1, root.GetProperty("totalProducts").GetProperty("value").GetInt64());
        Assert.Equal(1, root.GetProperty("activeUsers").GetProperty("value").GetInt64());
        Assert.Equal(1, root.GetProperty("activeBranches").GetProperty("value").GetInt64());
        Assert.Equal(1, root.GetProperty("activeWarehouses").GetProperty("value").GetInt64());
        Assert.Equal(2, root.GetProperty("pendingPurchaseOrders").GetProperty("value").GetInt64());
        Assert.False(root.GetProperty("lowStockItems").GetProperty("available").GetBoolean());
        Assert.False(root.GetProperty("lowStockByLocation").GetProperty("available").GetBoolean());
        Assert.False(root.GetProperty("todayMovements").GetProperty("available").GetBoolean());
        Assert.False(root.GetProperty("stockFlowChangePercent").GetProperty("available").GetBoolean());
        Assert.False(root.GetProperty("movementSamples").GetProperty("available").GetBoolean());
        Assert.False(root.GetProperty("topSellers").GetProperty("available").GetBoolean());

        var activity = root.GetProperty("recentActivity").EnumerateArray().ToArray();
        Assert.Equal(5, activity.Length);
        Assert.Equal("00000000-0000-0000-0000-000000000007", activity[0].GetProperty("id").GetString());
        Assert.Equal("00000000-0000-0000-0000-000000000006", activity[1].GetProperty("id").GetString());
        Assert.Equal("00000000-0000-0000-0000-000000000005", activity[2].GetProperty("id").GetString());
        Assert.Equal("System activity recorded", activity[2].GetProperty("title").GetString());
        Assert.Equal("system", activity[2].GetProperty("category").GetString());
        Assert.Equal("recorded", activity[2].GetProperty("outcome").GetString());
        var body = root.GetRawText();
        Assert.DoesNotContain("privacy-marker", body, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("private-category", body, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("private-outcome", body, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("actorUserId", body, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("targetId", body, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("changedFields", body, StringComparison.OrdinalIgnoreCase);

        using var after = new ApplicationDbContext(factory.DatabaseOptions);
        Assert.Equal(auditBefore, await after.AuditEvents.LongCountAsync());
        Assert.Equal(1, await after.Products.LongCountAsync());
        Assert.Equal(4, await after.Locations.LongCountAsync());
        Assert.Equal(2, await after.PurchaseOrders.LongCountAsync());
    }

    [Fact]
    public async Task Dashboard_requires_current_Admin_access_and_returns_only_sanitized_read_only_summary()
    {
        using var factory = new AuthenticationFactory();
        using var anonymous = factory.NewClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.GetAsync("/api/admin/dashboard")).StatusCode);

        var supplier = await factory.CreateUserAsync("Supplier");
        using var supplierClient = factory.NewClient();
        supplierClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue(
            "Bearer",
            (await factory.LoginAsync(supplierClient, supplier)).AccessToken
        );
        Assert.Equal(HttpStatusCode.Forbidden, (await supplierClient.GetAsync("/api/admin/dashboard")).StatusCode);

        var admin = await factory.CreateUserAsync("Admin");
        using var adminClient = factory.NewClient();
        adminClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue(
            "Bearer",
            (await factory.LoginAsync(adminClient, admin)).AccessToken
        );

        long productsBefore;
        long locationsBefore;
        long ordersBefore;
        long auditBefore;
        using (var database = new ApplicationDbContext(factory.DatabaseOptions))
        {
            productsBefore = await database.Products.LongCountAsync();
            locationsBefore = await database.Locations.LongCountAsync();
            ordersBefore = await database.PurchaseOrders.LongCountAsync();
            auditBefore = await database.AuditEvents.LongCountAsync();
        }

        using var response = await adminClient.GetAsync("/api/admin/dashboard");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.True(response.Headers.CacheControl?.NoStore);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var root = json.RootElement;
        Assert.Equal(0, root.GetProperty("totalProducts").GetProperty("value").GetInt64());
        Assert.Equal(2, root.GetProperty("activeUsers").GetProperty("value").GetInt64());
        Assert.Equal(0, root.GetProperty("activeBranches").GetProperty("value").GetInt64());
        Assert.Equal(0, root.GetProperty("activeWarehouses").GetProperty("value").GetInt64());
        Assert.Equal(0, root.GetProperty("pendingPurchaseOrders").GetProperty("value").GetInt64());
        Assert.False(root.GetProperty("lowStockItems").GetProperty("available").GetBoolean());
        Assert.False(root.GetProperty("todayMovements").GetProperty("available").GetBoolean());
        Assert.False(root.GetProperty("topSellers").GetProperty("available").GetBoolean());
        Assert.Equal("partial", root.GetProperty("recentActivityCoverage").GetString());
        Assert.True(root.GetProperty("recentActivity").GetArrayLength() <= 5);

        var body = root.GetRawText();
        Assert.DoesNotContain("actorUserId", body, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("targetId", body, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("changedFields", body, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("email", body, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("userName", body, StringComparison.OrdinalIgnoreCase);

        using var verification = new ApplicationDbContext(factory.DatabaseOptions);
        Assert.Equal(productsBefore, await verification.Products.LongCountAsync());
        Assert.Equal(locationsBefore, await verification.Locations.LongCountAsync());
        Assert.Equal(ordersBefore, await verification.PurchaseOrders.LongCountAsync());
        Assert.Equal(auditBefore, await verification.AuditEvents.LongCountAsync());
    }

    private static void AddLocation(ApplicationDbContext database, string code, string type, string status) =>
        database.Locations.Add(
            new Location
            {
                Id = Guid.NewGuid(),
                Code = code,
                NormalizedCode = code,
                Name = code,
                NormalizedName = code,
                Type = type,
                Status = status,
                Address = "",
                Description = "",
            }
        );

    private static PurchaseOrder CreateDraftOrder(string userId, string reference, DateTimeOffset now) =>
        new()
        {
            Id = Guid.NewGuid(),
            Reference = reference,
            Status = PurchaseOrder.DraftStatus,
            SupplierId = "test-supplier",
            SupplierNameSnapshot = "Test supplier",
            WarehouseId = "WH-A02-01",
            WarehouseNameSnapshot = "Test warehouse",
            CreatedByUserId = userId,
            CreatedAtUtc = now,
            UpdatedAtUtc = now,
        };

    private static void AddAudit(
        ApplicationDbContext database,
        Guid id,
        DateTime occurredAtUtc,
        string code,
        string category,
        string outcome,
        string actorUserId
    ) =>
        database.AuditEvents.Add(
            new AuditEvent
            {
                Id = id,
                OccurredAtUtc = DateTime.SpecifyKind(occurredAtUtc, DateTimeKind.Utc),
                Code = code,
                Category = category,
                Outcome = outcome,
                ActorUserId = actorUserId,
                ActorDisplay = "privacy-marker",
                ActorRoles = "Admin",
                TargetType = "account",
                TargetId = "private-target",
                CorrelationId = "a02-test",
                ChangedFields = "private-change",
            }
        );
}
