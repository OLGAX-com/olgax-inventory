using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Admin.MasterData;
using Aurevix.Api.Modules.Branch;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class BranchWorkspaceTests
{
    [Fact]
    public async Task DevelopmentProvisioningRollsBackOnFailureAndPreservesExistingPasswords()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var buyer = await factory.CreateUserAsync("PurchasingManager");
        var code = "BR-TEST";
        await factory.MutateAsync(
            async (db, _) =>
            {
                db.Locations.Add(
                    new Location
                    {
                        Code = code,
                        NormalizedCode = code,
                        Name = "Test",
                        NormalizedName = "TEST",
                        Type = "Branch",
                        Status = "Active",
                    }
                );
                await db.SaveChangesAsync();
            }
        );
        Task Provision(string manager, string staff) =>
            factory.MutateAsync((db, users) => BranchDevAccounts.ProvisionAsync(db, users, code, manager, staff));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Provision(factory.Password, "short"));
        using (var verify = new ApplicationDbContext(factory.DatabaseOptions))
            Assert.False(await verify.Users.AnyAsync(x => x.UserName == "branchmanager_test"));
        await Provision(factory.Password, factory.Password + "S");
        await Provision(factory.Password + "changed", factory.Password + "different");
        foreach (
            var (username, password, role) in new[]
            {
                ("branchmanager_test", factory.Password, "BranchManager"),
                ("branchstaff_test", factory.Password + "S", "BranchStaff"),
            }
        )
        {
            var reply = await client.PostAsJsonAsync("/api/auth/login", new { username, password });
            reply.EnsureSuccessStatusCode();
            var auth = await reply.Content.ReadFromJsonAsync<Aurevix.Api.Auth.LoginResponse>();
            Assert.Equal(new[] { role }, auth!.User.Roles);
        }
        await factory.LoginAsync(client, buyer);
    }

    [Fact]
    public async Task BranchSampleDataIsIdempotentScopedAndPreservesChangedStock()
    {
        using var factory = new AuthenticationFactory();
        var manager = await factory.CreateUserAsync("BranchManager");
        var staff = await factory.CreateUserAsync("BranchStaff");
        await factory.MutateAsync(
            async (db, _) =>
            {
                var existingManager = await db.Users.SingleAsync(x => x.Id == manager.Id);
                var existingStaff = await db.Users.SingleAsync(x => x.Id == staff.Id);
                existingManager.UserName = "renamed-manager-account";
                existingManager.NormalizedUserName = "RENAMED-MANAGER-ACCOUNT";
                existingStaff.UserName = "renamed-staff-account";
                existingStaff.NormalizedUserName = "RENAMED-STAFF-ACCOUNT";
                await db.SaveChangesAsync();
            }
        );
        await factory.MutateAsync(
            async (db, _) =>
            {
                db.Locations.AddRange(
                    new Location
                    {
                        Code = BranchSampleData.ManagerBranchCode,
                        NormalizedCode = BranchSampleData.ManagerBranchCode,
                        Name = "Moratuwa Test Branch",
                        NormalizedName = "MORATUWA TEST BRANCH",
                        Type = "Branch",
                        Status = "Active",
                        Version = 1,
                    },
                    new Location
                    {
                        Code = BranchSampleData.StaffBranchCode,
                        NormalizedCode = BranchSampleData.StaffBranchCode,
                        Name = "Colombo Test Branch",
                        NormalizedName = "COLOMBO TEST BRANCH",
                        Type = "Branch",
                        Status = "Active",
                        Version = 1,
                    }
                );
                await db.SaveChangesAsync();
                var managerBranch = await db.Locations.SingleAsync(x => x.Code == BranchSampleData.ManagerBranchCode);
                db.BranchMembers.AddRange(
                    new BranchMember { UserId = manager.Id, LocationId = managerBranch.Id },
                    new BranchMember { UserId = staff.Id, LocationId = managerBranch.Id }
                );
                await db.SaveChangesAsync();
            }
        );

        await factory.MutateAsync((db, _) => BranchSampleData.SeedAsync(db, BranchSampleData.ManagerBranchCode));
        await factory.MutateAsync((db, _) => BranchSampleData.SeedAsync(db, BranchSampleData.ManagerBranchCode));
        await factory.MutateAsync((db, _) => BranchSampleData.SeedAsync(db, BranchSampleData.StaffBranchCode));

        Guid changedSkuId;
        Guid managerBranchId;
        string managerId;
        Guid changedEntryId;
        using (var verify = new ApplicationDbContext(factory.DatabaseOptions))
        {
            managerBranchId = await verify
                .Locations.Where(x => x.Code == BranchSampleData.ManagerBranchCode)
                .Select(x => x.Id)
                .SingleAsync();
            var staffBranchId = await verify
                .Locations.Where(x => x.Code == BranchSampleData.StaffBranchCode)
                .Select(x => x.Id)
                .SingleAsync();
            var managerMember = await verify.BranchMembers.SingleAsync(x =>
                x.LocationId == managerBranchId
                && verify.UserRoles.Any(r =>
                    r.UserId == x.UserId
                    && verify.Roles.Any(role => role.Id == r.RoleId && role.Name == "BranchManager")
                )
            );
            managerId = managerMember.UserId;
            Assert.Equal(5, await verify.BranchStocks.CountAsync(x => x.LocationId == managerBranchId));
            Assert.Equal(
                19,
                await verify.BranchEntries.CountAsync(x =>
                    x.LocationId == managerBranchId && x.Note.StartsWith("[DEVELOPMENT SAMPLE] ")
                )
            );
            Assert.Equal(5, await verify.BranchStocks.CountAsync(x => x.LocationId == staffBranchId));
            Assert.Empty(
                await verify
                    .BranchEntries.Where(x =>
                        x.LocationId == staffBranchId && x.Note.StartsWith("[DEVELOPMENT SAMPLE] ")
                    )
                    .ToListAsync()
            );
            changedSkuId = await verify
                .BranchStocks.Where(x => x.LocationId == managerBranchId)
                .Select(x => x.ProductSkuId)
                .FirstAsync();
            changedEntryId = await verify
                .BranchEntries.Where(x =>
                    x.LocationId == managerBranchId
                    && x.Kind == "Request"
                    && x.Status == "Pending"
                    && x.Note.StartsWith("[DEVELOPMENT SAMPLE] ")
                )
                .Select(x => x.Id)
                .SingleAsync();
        }

        await factory.MutateAsync(
            async (db, _) =>
            {
                var stock = await db.BranchStocks.FindAsync(managerBranchId, changedSkuId);
                stock!.Quantity += 1;
                stock.Version = Guid.NewGuid();
                var changedEntry = await db.BranchEntries.FindAsync(changedEntryId);
                changedEntry!.Status = "Approved";
                changedEntry.ReviewedById = managerId;
                changedEntry.ReviewedUtc = DateTime.UtcNow;
                db.BranchEntries.Add(
                    new BranchEntry
                    {
                        Id = Guid.NewGuid(),
                        LocationId = managerBranchId,
                        ActorId = managerId,
                        Kind = "Request",
                        Status = "Pending",
                        Note = "Manually created record",
                        Quantity = 1,
                        CreatedUtc = DateTime.UtcNow,
                    }
                );
                await db.SaveChangesAsync();
            }
        );

        await factory.MutateAsync(
            (db, _) => BranchSampleData.ResetAsync(db, BranchSampleData.ManagerBranchCode, dryRun: true)
        );
        await factory.MutateAsync(
            (db, _) => BranchSampleData.ResetAsync(db, BranchSampleData.ManagerBranchCode, dryRun: false)
        );
        await factory.MutateAsync(
            (db, _) => BranchSampleData.ResetAsync(db, BranchSampleData.ManagerBranchCode, dryRun: false)
        );

        using (var verify = new ApplicationDbContext(factory.DatabaseOptions))
        {
            Assert.Single(await verify.BranchStocks.Where(x => x.LocationId == managerBranchId).ToListAsync());
            Assert.Empty(
                await verify
                    .BranchEntries.Where(x =>
                        x.LocationId == managerBranchId
                        && x.Note.StartsWith("[DEVELOPMENT SAMPLE] ")
                        && x.Id != changedEntryId
                    )
                    .ToListAsync()
            );
            Assert.Equal("Approved", (await verify.BranchEntries.FindAsync(changedEntryId))!.Status);
            Assert.Equal(
                "Manually created record",
                (
                    await verify.BranchEntries.SingleAsync(x =>
                        x.LocationId == managerBranchId && x.Note == "Manually created record"
                    )
                ).Note
            );
            Assert.Equal(5, await verify.BranchStocks.CountAsync(x => x.LocationId != managerBranchId));
        }

        await factory.MutateAsync(
            (db, _) => BranchSampleData.ResetAsync(db, BranchSampleData.StaffBranchCode, dryRun: false)
        );
        await factory.MutateAsync(
            (db, _) => BranchSampleData.ResetAsync(db, BranchSampleData.StaffBranchCode, dryRun: false)
        );
        using var final = new ApplicationDbContext(factory.DatabaseOptions);
        Assert.Single(await final.BranchStocks.ToListAsync());
        Assert.Equal(
            "Manually created record",
            (await final.BranchEntries.SingleAsync(x => x.Note == "Manually created record")).Note
        );
        Assert.Equal("Approved", (await final.BranchEntries.SingleAsync(x => x.Id == changedEntryId)).Status);
        Assert.Equal(2, await final.BranchMembers.CountAsync());
        Assert.Equal("renamed-manager-account", (await final.Users.FindAsync(manager.Id))!.UserName);
        Assert.Equal("renamed-staff-account", (await final.Users.FindAsync(staff.Id))!.UserName);
        Assert.Equal(1, await final.UserRoles.CountAsync(role => role.UserId == manager.Id));
        Assert.Equal(1, await final.UserRoles.CountAsync(role => role.UserId == staff.Id));
        Assert.True(await final.ProductSkus.CountAsync() < 5);
        Assert.False(await final.Locations.AnyAsync(location => location.Code == "SAMPLE-WH-01"));
    }

    [Fact]
    public void BranchSampleCommandsRejectUnapprovedBranchesAndDatabaseTargets()
    {
        Assert.Equal("BR-TEST-01", BranchSampleData.ValidateBranchCode("br-test-01"));
        Assert.Equal("BR-TEST-02", BranchSampleData.ValidateBranchCode("BR-TEST-02"));
        Assert.Throws<InvalidOperationException>(() => BranchSampleData.ValidateBranchCode("BR-REAL-01"));
        Assert.Throws<InvalidOperationException>(() => BranchSampleData.ValidateBranchCode("DEV-BR-MANAGER"));
        Assert.Throws<InvalidOperationException>(() =>
            BranchSampleData.ValidateTarget(
                "Production",
                "neon-development",
                "Host=dev.neon.tech;Database=neondb",
                "dev.neon.tech"
            )
        );
        Assert.Throws<InvalidOperationException>(() =>
            BranchSampleData.ValidateTarget("Development", "local", "Host=localhost;Database=aurevix", "dev.neon.tech")
        );
        Assert.Throws<InvalidOperationException>(() =>
            BranchSampleData.ValidateTarget(
                "Development",
                "neon-development",
                "Host=other.neon.tech;Database=neondb",
                "dev.neon.tech"
            )
        );
        Assert.Throws<InvalidOperationException>(() =>
            BranchSampleData.ValidateTarget(
                "Development",
                "neon-development",
                "Host=dev-pooler.neon.tech;Database=neondb",
                "dev-pooler.neon.tech"
            )
        );
        Assert.Throws<InvalidOperationException>(() =>
            BranchSampleData.ValidateTarget(
                "Development",
                "neon-development",
                "Host=dev.neon.tech;Database=other",
                "dev.neon.tech"
            )
        );
        Assert.Throws<InvalidOperationException>(() =>
            BranchSampleData.ValidateTarget(
                "Development",
                "neon-development",
                "Host=dev.neon.tech;Database=neondb",
                null
            )
        );
    }

    [Fact]
    public async Task RefreshValidatesBranchCookieAndLogoutRevokesIt()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var user = await factory.CreateUserAsync("BranchManager");
        var response = await client.PostAsJsonAsync(
            "/api/auth/login",
            new { username = user.UserName, password = factory.Password }
        );
        response.EnsureSuccessStatusCode();
        var cookie = response.Headers.GetValues("Set-Cookie").Single(x => x.StartsWith("aurevix-branch-session="));
        Assert.Contains("httponly", cookie.ToLowerInvariant());
        Assert.Contains("secure", cookie.ToLowerInvariant());
        var token = (await response.Content.ReadFromJsonAsync<Aurevix.Api.Auth.LoginResponse>())!.AccessToken;
        using var restore = factory.NewClient();
        restore.DefaultRequestHeaders.Add("Cookie", cookie.Split(';')[0]);
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await restore.PostAsync("/api/auth/branch-session", null)).StatusCode
        );
        restore.DefaultRequestHeaders.Add("X-Aurevix-Restore", "1");
        (await restore.PostAsync("/api/auth/branch-session", null)).EnsureSuccessStatusCode();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        (await client.PostAsync("/api/auth/logout", null)).EnsureSuccessStatusCode();
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await restore.PostAsync("/api/auth/branch-session", null)).StatusCode
        );
    }

    [Fact]
    public Task ScopedUsersCountRequestReviewAndMessageThroughAuthenticatedApi() => ExerciseWorkspace(false);

    [PostgresFact]
    public Task MigratedPostgresSupportsAuthenticatedBranchWorkflows() => ExerciseWorkspace(true);

    private static async Task ExerciseWorkspace(bool postgres)
    {
        using var factory = new AuthenticationFactory(postgres: postgres);
        using var manager = factory.NewClient();
        using var staff = factory.NewClient();
        using var other = factory.NewClient();
        const string root = "/api/branch/";
        Assert.Equal(HttpStatusCode.Unauthorized, (await staff.GetAsync(root + "workspace")).StatusCode);
        var users = new List<string>();
        var identities = new List<ApplicationUser>();
        foreach (
            var (client, role) in new[] { (manager, "BranchManager"), (staff, "BranchStaff"), (other, "BranchManager") }
        )
        {
            var user = await factory.CreateUserAsync(role);
            var login = await factory.LoginAsync(client, user);
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", login.AccessToken);
            users.Add(user.Id);
            identities.Add(user);
        }
        Assert.Equal(HttpStatusCode.Forbidden, (await manager.GetAsync(root + "workspace")).StatusCode);
        var sku = Guid.NewGuid();
        await factory.MutateAsync(
            async (db, _) =>
            {
                var first = new Location
                {
                    Code = "BR-A",
                    NormalizedCode = "BR-A",
                    Name = "A",
                    NormalizedName = "A",
                    Type = "Branch",
                    Status = "Active",
                };
                var second = new Location
                {
                    Code = "BR-B",
                    NormalizedCode = "BR-B",
                    Name = "B",
                    NormalizedName = "B",
                    Type = "Branch",
                    Status = "Active",
                };
                db.Locations.AddRange(first, second);
                var product = new Product
                {
                    Name = "Item",
                    Category = new Category { Name = "Food" },
                    BaseUnit = new Unit { Name = "Each" },
                };
                db.Products.Add(product);
                db.ProductSkus.Add(
                    new ProductSku
                    {
                        Id = sku,
                        ProductId = product.Id,
                        Sku = "SKU-A",
                        NormalizedSku = "SKU-A",
                    }
                );
                for (var i = 0; i < users.Count; i++)
                    db.BranchMembers.Add(new BranchMember { UserId = users[i], Location = i == 2 ? second : first });
                await db.SaveChangesAsync();
            }
        );
        // Adding BranchMembers is an authorization-scope change and revokes existing sessions.
        foreach (
            var (client, user) in new[] { (manager, identities[0]), (staff, identities[1]), (other, identities[2]) }
        )
        {
            var login = await factory.LoginAsync(client, user);
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", login.AccessToken);
        }
        async Task<JsonElement> Read(HttpClient c) => await c.GetFromJsonAsync<JsonElement>(root + "workspace");
        async Task<HttpStatusCode> Count(HttpClient c, int qty, Guid? version, int? threshold) =>
            (
                await c.PutAsJsonAsync(root + "stock", new StockCount(sku, qty, version, "Physical count", threshold))
            ).StatusCode;
        Assert.Equal(HttpStatusCode.Forbidden, await Count(staff, 4, null, 1));
        Assert.Equal(HttpStatusCode.NoContent, await Count(manager, 4, null, 1));
        var version = (await Read(staff)).GetProperty("stocks")[0].GetProperty("version").GetGuid();
        Assert.Equal(HttpStatusCode.BadRequest, await Count(staff, -1, version, null));
        Assert.Equal(HttpStatusCode.NoContent, await Count(staff, 2, version, null));
        Assert.Equal(HttpStatusCode.Conflict, await Count(staff, 1, version, null));
        Assert.Empty((await Read(other)).GetProperty("stocks").EnumerateArray());
        (
            await staff.PostAsJsonAsync(root + "entries", new EntryInput("Request", sku, 3, "Restock", null))
        ).EnsureSuccessStatusCode();
        var request = (await Read(manager))
            .GetProperty("entries")
            .EnumerateArray()
            .Single(e => e.GetProperty("kind").GetString() == "Request")
            .GetProperty("id")
            .GetGuid();
        async Task<HttpStatusCode> Review(HttpClient c, string status) =>
            (await c.PatchAsJsonAsync(root + "entries/" + request, new ReviewInput(status))).StatusCode;
        Assert.Equal(HttpStatusCode.Forbidden, await Review(staff, "Approved"));
        Assert.Equal(HttpStatusCode.NotFound, await Review(other, "Approved"));
        Assert.Equal(HttpStatusCode.NoContent, await Review(manager, "Approved"));
        Assert.Equal(HttpStatusCode.Conflict, await Review(manager, "Rejected"));
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (
                await staff.PostAsJsonAsync(root + "entries", new EntryInput("Message", null, 0, "hello", users[2]))
            ).StatusCode
        );
        (
            await manager.PostAsJsonAsync(root + "entries", new EntryInput("Task", null, 0, "Check shelf", users[1]))
        ).EnsureSuccessStatusCode();
        var task = (await Read(staff))
            .GetProperty("entries")
            .EnumerateArray()
            .Single(e => e.GetProperty("kind").GetString() == "Task")
            .GetProperty("id")
            .GetGuid();
        (
            await staff.PatchAsJsonAsync(root + "entries/" + task, new ReviewInput("Acknowledged"))
        ).EnsureSuccessStatusCode();
        (
            await staff.PatchAsJsonAsync(root + "entries/" + task, new ReviewInput("Completed"))
        ).EnsureSuccessStatusCode();
        (
            await manager.PostAsJsonAsync(root + "report-exports", new ExportInput("Inventory", "CSV"))
        ).EnsureSuccessStatusCode();
        Assert.Equal(
            HttpStatusCode.Forbidden,
            (await staff.PostAsJsonAsync(root + "report-exports", new ExportInput("Inventory", "CSV"))).StatusCode
        );
        (
            await staff.PostAsJsonAsync(root + "entries", new EntryInput("Damage", sku, 1, "Damaged box", null))
        ).EnsureSuccessStatusCode();
        (
            await staff.PostAsJsonAsync(
                root + "entries",
                new EntryInput("Message", null, 0, "Please inspect shelf", users[0])
            )
        ).EnsureSuccessStatusCode();
        (await staff.PutAsJsonAsync(root + "settings", new ThemeInput("dark"))).EnsureSuccessStatusCode();
        var details = new PersonalDetails(
            "Branch",
            "",
            "Tester",
            "Branch Tester",
            null,
            "",
            "",
            "",
            "",
            null,
            "",
            "",
            "",
            "",
            ""
        );
        (await staff.PutAsJsonAsync(root + "personal-details", details)).EnsureSuccessStatusCode();
        Assert.Equal(
            "Branch Tester",
            (await staff.GetFromJsonAsync<JsonElement>(root + "personal-details"))
                .GetProperty("displayName")
                .GetString()
        );
        var report = (await Read(manager))
            .GetProperty("entries")
            .EnumerateArray()
            .Single(e => e.GetProperty("kind").GetString() == "Damage")
            .GetProperty("id")
            .GetGuid();
        var current = (await Read(manager)).GetProperty("stocks")[0].GetProperty("version").GetGuid();
        var removalUrl = root + "entries/" + report;
        Assert.Equal(
            HttpStatusCode.Conflict,
            (await manager.PatchAsJsonAsync(removalUrl, new ReviewInput("Removed", version))).StatusCode
        );
        (await manager.PatchAsJsonAsync(removalUrl, new ReviewInput("Removed", current))).EnsureSuccessStatusCode();
        Assert.Equal(
            HttpStatusCode.Conflict,
            (await manager.PatchAsJsonAsync(removalUrl, new ReviewInput("Removed", current))).StatusCode
        );
        (await staff.PutAsJsonAsync(root + "notifications/read", new { })).EnsureSuccessStatusCode();
        var warehouse = new Location
        {
            Code = "WH_001",
            NormalizedCode = "WH_001",
            Name = "Warehouse",
            NormalizedName = "WAREHOUSE",
            Type = "Warehouse",
            Status = "Active",
        };
        await factory.MutateAsync(
            async (db, _) =>
            {
                db.Locations.Add(warehouse);
                db.WarehouseStockItems.Add(new WarehouseStockItem
                {
                    Zone = new WarehouseZone { Code = "Z1", NormalizedCode = "Z1" },
                    Sku = "SKU-A", NormalizedSku = "SKU-A", MasterProductSkuId = sku, Name = "SKU A", StockQty = 4,
                });
                await db.SaveChangesAsync();
            }
        );
        var order = new WarehouseRequest(warehouse.Id, [new(sku, 4)], "Replenish",
            "High", DateOnly.FromDateTime(DateTime.UtcNow.AddDays(1)), "Low stock");
        Assert.Equal(
            HttpStatusCode.Forbidden,
            (await staff.PostAsJsonAsync(root + "warehouse-requests", order)).StatusCode
        );
        (await manager.PostAsJsonAsync(root + "warehouse-requests", order)).EnsureSuccessStatusCode();
        using var verify = new ApplicationDbContext(factory.DatabaseOptions);
        Assert.Equal(1, (await verify.BranchStocks.SingleAsync()).Quantity);
        Assert.Equal("dark", (await verify.BranchMembers.FindAsync(users[1]))!.Theme);
        Assert.Equal("Branch Tester", (await verify.Users.FindAsync(users[1]))!.FullName);
        Assert.Empty((await Read(other)).GetProperty("entries").EnumerateArray());
    }
}
