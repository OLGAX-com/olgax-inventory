using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Aurevix.Api.Auth;
using Aurevix.Api.Modules.Admin.MasterData;
using Aurevix.Api.Modules.Branch;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class BranchManagerEmploymentTests
{
    private const string Endpoint = "/api/branch/me/employment";

    [Fact]
    public Task EmploymentIsPrivateAndReadOnly() => VerifyEmployment(postgres: false);

    [PostgresFact]
    public Task MigratedEmploymentIsPrivateAndReadOnly() => VerifyEmployment(postgres: true);

    private static async Task VerifyEmployment(bool postgres)
    {
        using var factory = new AuthenticationFactory(postgres: postgres);
        using var manager = factory.NewClient();
        using var colleague = factory.NewClient();
        using var staff = factory.NewClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await manager.GetAsync(Endpoint)).StatusCode);
        var owner = await factory.CreateUserAsync("BranchManager");
        var other = await factory.CreateUserAsync("BranchManager");
        var staffUser = await factory.CreateUserAsync("BranchStaff");
        await Authenticate(factory, manager, owner);
        await Authenticate(factory, colleague, other);
        await Authenticate(factory, staff, staffUser);
        Assert.Equal(HttpStatusCode.Forbidden, (await manager.GetAsync(Endpoint)).StatusCode);

        var branch = Site("BR-A", "Branch");
        var warehouse = Site("WH-A", "Warehouse");
        await factory.MutateAsync(
            async (db, _) =>
            {
                db.Locations.AddRange(branch, warehouse);
                foreach (var user in new[] { owner, other, staffUser })
                    db.BranchMembers.Add(new BranchMember { UserId = user.Id, Location = branch });
                await db.SaveChangesAsync();
            }
        );

        // Adding BranchMembers is an authorization-scope change and revokes existing sessions.
        await Authenticate(factory, manager, owner);
        await Authenticate(factory, colleague, other);
        await Authenticate(factory, staff, staffUser);
        Assert.Equal(HttpStatusCode.OK, (await manager.GetAsync(Endpoint)).StatusCode);
        await factory.MutateAsync(
            async (db, _) =>
            {
                db.Set<BranchManagerEmployment>()
                    .Add(
                        new()
                        {
                            UserId = owner.Id,
                            WarehouseId = warehouse.Id,
                            JoinedDate = new(2021, 4, 2),
                            ExperienceMonths = 63,
                            EmployeeId = "PRIVATE-EMP-7",
                            EmploymentType = "Permanent",
                            MonthlySalary = 123456.78m,
                            SalaryCurrency = "LKR",
                        }
                    );
                await db.SaveChangesAsync();
            }
        );

        var response = await manager.GetAsync(Endpoint);
        response.EnsureSuccessStatusCode();
        Assert.True(response.Headers.CacheControl?.NoStore);
        var original = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("BranchManager", original.GetProperty("jobRole").GetString());
        Assert.Equal(warehouse.Name, original.GetProperty("warehouse").GetString());
        Assert.Equal("2021-04-02", original.GetProperty("joinedDate").GetString());
        Assert.Equal(63, original.GetProperty("experienceMonths").GetInt32());
        Assert.Equal("Permanent", original.GetProperty("employmentType").GetString());
        Assert.Equal("PRIVATE-EMP-7", original.GetProperty("employeeId").GetString());
        Assert.Equal("123456.78", original.GetProperty("monthlySalary").GetString());
        Assert.Equal("LKR", original.GetProperty("salaryCurrency").GetString());
        Assert.Equal("Active", original.GetProperty("accountStatus").GetString());

        var self = await colleague.GetFromJsonAsync<JsonElement>(Endpoint + "?userId=" + owner.Id);
        foreach (
            var field in new[]
            {
                "warehouse",
                "joinedDate",
                "experienceMonths",
                "employmentType",
                "employeeId",
                "monthlySalary",
                "salaryCurrency",
            }
        )
            Assert.Equal(JsonValueKind.Null, self.GetProperty(field).ValueKind);
        Assert.Equal(HttpStatusCode.NotFound, (await colleague.GetAsync(Endpoint + "/" + owner.Id)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await staff.GetAsync(Endpoint)).StatusCode);
        Assert.Equal(
            HttpStatusCode.MethodNotAllowed,
            (await manager.PutAsJsonAsync(Endpoint, new { monthlySalary = 1 })).StatusCode
        );

        (
            await manager.PutAsJsonAsync(
                "/api/branch/personal-details",
                new
                {
                    firstName = "Updated",
                    middleName = "",
                    lastName = "Manager",
                    displayName = "Updated Manager",
                    dob = (string?)null,
                    nic = "",
                    gender = "",
                    hometown = "",
                    age = "",
                    email = "manager@example.invalid",
                    phone = "",
                    address = "",
                    city = "",
                    province = "",
                    photo = "",
                    monthlySalary = 1,
                    employeeId = "UNAUTHORIZED",
                    warehouseId = branch.Id,
                }
            )
        ).EnsureSuccessStatusCode();
        var personal = await manager.GetFromJsonAsync<JsonElement>("/api/branch/personal-details");
        Assert.Equal("Updated Manager", personal.GetProperty("displayName").GetString());
        Assert.False(personal.GetProperty("details").TryGetProperty("monthlySalary", out _));
        var unchanged = await manager.GetFromJsonAsync<JsonElement>(Endpoint);
        Assert.Equal(original.GetRawText(), unchanged.GetRawText());
        var workspace = await staff.GetStringAsync("/api/branch/workspace");
        Assert.DoesNotContain("PRIVATE-EMP-7", workspace);
        Assert.DoesNotContain("monthlySalary", workspace);

        var parentWarehouse = Site("WH-PARENT", "Warehouse");
        await factory.MutateAsync(
            async (db, _) =>
            {
                var attached = await db.Locations.FindAsync(branch.Id);
                attached!.Parent = parentWarehouse;
                db.Locations.Add(parentWarehouse);
                await db.SaveChangesAsync();
            }
        );
        var fallback = await colleague.GetFromJsonAsync<JsonElement>(Endpoint);
        Assert.Equal(parentWarehouse.Name, fallback.GetProperty("warehouse").GetString());
        Assert.Equal(
            warehouse.Name,
            (await manager.GetFromJsonAsync<JsonElement>(Endpoint)).GetProperty("warehouse").GetString()
        );
        await factory.MutateAsync(
            async (db, _) =>
            {
                var user = await db.Users.FindAsync(owner.Id);
                user!.IsActive = false;
                await db.SaveChangesAsync();
            }
        );
        Assert.Equal(HttpStatusCode.Unauthorized, (await manager.GetAsync(Endpoint)).StatusCode);
    }

    private static Location Site(string code, string type) =>
        new()
        {
            Code = code,
            NormalizedCode = code,
            Name = code,
            NormalizedName = code,
            Type = type,
            Status = "Active",
        };

    private static async Task Authenticate(AuthenticationFactory factory, HttpClient client, ApplicationUser user)
    {
        var login = await factory.LoginAsync(client, user);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", login.AccessToken);
    }
}
