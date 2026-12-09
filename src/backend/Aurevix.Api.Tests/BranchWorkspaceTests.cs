using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Admin.MasterData;
using Aurevix.Api.Modules.Branch;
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
        await factory.MutateAsync(async (db, _) => {
            db.Locations.Add(new Location { Code=code,NormalizedCode=code,Name="Test",NormalizedName="TEST",Type="Branch",Status="Active" });
            await db.SaveChangesAsync();
        });
        Task Provision(string manager,string staff) => factory.MutateAsync((db,users) =>
            BranchDevAccounts.ProvisionAsync(db,users,code,manager,staff));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Provision(factory.Password,"short"));
        using (var verify = new ApplicationDbContext(factory.DatabaseOptions))
            Assert.False(await verify.Users.AnyAsync(x=>x.UserName=="branchmanager_test"));
        await Provision(factory.Password,factory.Password+"S");
        await Provision(factory.Password+"changed",factory.Password+"different");
        foreach (var (username,password,role) in new[] {
            ("branchmanager_test",factory.Password,"BranchManager"),("branchstaff_test",factory.Password+"S","BranchStaff") })
        {
            var reply=await client.PostAsJsonAsync("/api/auth/login",new {username,password});
            reply.EnsureSuccessStatusCode();
            var auth=await reply.Content.ReadFromJsonAsync<Aurevix.Api.Auth.LoginResponse>();
            Assert.Equal(new[]{role},auth!.User.Roles);
        }
        await factory.LoginAsync(client,buyer);
    }

    [Fact]
    public async Task RefreshValidatesBranchCookieAndLogoutRevokesIt()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var user = await factory.CreateUserAsync("BranchManager");
        var response = await client.PostAsJsonAsync("/api/auth/login",new { username=user.UserName,password=factory.Password });
        response.EnsureSuccessStatusCode();
        var cookie=response.Headers.GetValues("Set-Cookie").Single(x=>x.StartsWith("aurevix-branch-session="));
        Assert.Contains("httponly",cookie.ToLowerInvariant());
        Assert.Contains("secure",cookie.ToLowerInvariant());
        var token=(await response.Content.ReadFromJsonAsync<Aurevix.Api.Auth.LoginResponse>())!.AccessToken;
        using var restore=factory.NewClient();
        restore.DefaultRequestHeaders.Add("Cookie",cookie.Split(';')[0]);
        Assert.Equal(HttpStatusCode.Unauthorized,(await restore.PostAsync("/api/auth/branch-session",null)).StatusCode);
        restore.DefaultRequestHeaders.Add("X-Aurevix-Restore","1");
        (await restore.PostAsync("/api/auth/branch-session",null)).EnsureSuccessStatusCode();
        client.DefaultRequestHeaders.Authorization=new AuthenticationHeaderValue("Bearer",token);
        (await client.PostAsync("/api/auth/logout",null)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Unauthorized,(await restore.PostAsync("/api/auth/branch-session",null)).StatusCode);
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
        foreach (var (client, role) in new[] { (manager, "BranchManager"), (staff, "BranchStaff"), (other, "BranchManager") })
        {
            var user = await factory.CreateUserAsync(role);
            var login = await factory.LoginAsync(client, user);
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", login.AccessToken);
            users.Add(user.Id);
        }
        Assert.Equal(HttpStatusCode.Forbidden, (await manager.GetAsync(root + "workspace")).StatusCode);
        var sku = Guid.NewGuid();
        await factory.MutateAsync(async (db, _) =>
        {
            var first = new Location { Code = "BR-A", NormalizedCode = "BR-A", Name = "A", NormalizedName = "A", Type = "Branch", Status = "Active" };
            var second = new Location { Code = "BR-B", NormalizedCode = "BR-B", Name = "B", NormalizedName = "B", Type = "Branch", Status = "Active" };
            db.Locations.AddRange(first, second);
            var product = new Product { Name = "Item", Category = new Category { Name = "Food" }, BaseUnit = new Unit { Name = "Each" } };
            db.Products.Add(product);
            db.ProductSkus.Add(new ProductSku { Id = sku, ProductId = product.Id, Sku = "SKU-A", NormalizedSku = "SKU-A" });
            for (var i = 0; i < users.Count; i++)
                db.BranchMembers.Add(new BranchMember { UserId = users[i], Location = i == 2 ? second : first });
            await db.SaveChangesAsync();
        });
        async Task<JsonElement> Read(HttpClient c) => await c.GetFromJsonAsync<JsonElement>(root + "workspace");
        async Task<HttpStatusCode> Count(HttpClient c,int qty,Guid? version,int? threshold) =>
            (await c.PutAsJsonAsync(root+"stock", new StockCount(sku,qty,version,"Physical count",threshold))).StatusCode;
        Assert.Equal(HttpStatusCode.Forbidden, await Count(staff,4,null,1));
        Assert.Equal(HttpStatusCode.NoContent, await Count(manager,4,null,1));
        var version = (await Read(staff)).GetProperty("stocks")[0].GetProperty("version").GetGuid();
        Assert.Equal(HttpStatusCode.BadRequest, await Count(staff,-1,version,null));
        Assert.Equal(HttpStatusCode.NoContent, await Count(staff,2,version,null));
        Assert.Equal(HttpStatusCode.Conflict, await Count(staff,1,version,null));
        Assert.Empty((await Read(other)).GetProperty("stocks").EnumerateArray());
        (await staff.PostAsJsonAsync(root+"entries", new EntryInput("Request",sku,3,"Restock",null))).EnsureSuccessStatusCode();
        var request = (await Read(manager)).GetProperty("entries").EnumerateArray().Single(e=>e.GetProperty("kind").GetString()=="Request").GetProperty("id").GetGuid();
        async Task<HttpStatusCode> Review(HttpClient c,string status) => (await c.PatchAsJsonAsync(root+"entries/"+request,new ReviewInput(status))).StatusCode;
        Assert.Equal(HttpStatusCode.Forbidden, await Review(staff,"Approved"));
        Assert.Equal(HttpStatusCode.NotFound, await Review(other,"Approved"));
        Assert.Equal(HttpStatusCode.NoContent, await Review(manager,"Approved"));
        Assert.Equal(HttpStatusCode.Conflict, await Review(manager,"Rejected"));
        Assert.Equal(HttpStatusCode.BadRequest,(await staff.PostAsJsonAsync(root+"entries",new EntryInput("Message",null,0,"hello",users[2]))).StatusCode);
        (await manager.PostAsJsonAsync(root+"entries",new EntryInput("Task",null,0,"Check shelf",users[1]))).EnsureSuccessStatusCode();
        var task=(await Read(staff)).GetProperty("entries").EnumerateArray().Single(e=>e.GetProperty("kind").GetString()=="Task").GetProperty("id").GetGuid();
        (await staff.PatchAsJsonAsync(root+"entries/"+task,new ReviewInput("Acknowledged"))).EnsureSuccessStatusCode();
        (await staff.PatchAsJsonAsync(root+"entries/"+task,new ReviewInput("Completed"))).EnsureSuccessStatusCode();
        (await manager.PostAsJsonAsync(root+"report-exports",new BranchController.ExportInput("Inventory","CSV"))).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Forbidden,(await staff.PostAsJsonAsync(root+"report-exports",new BranchController.ExportInput("Inventory","CSV"))).StatusCode);
        (await staff.PostAsJsonAsync(root+"entries",new EntryInput("Damage",sku,1,"Damaged box",null))).EnsureSuccessStatusCode();
        (await staff.PostAsJsonAsync(root+"entries",new EntryInput("Message",null,0,"Please inspect shelf",users[0]))).EnsureSuccessStatusCode();
        (await staff.PutAsJsonAsync(root+"settings",new ThemeInput("dark"))).EnsureSuccessStatusCode();
        var details = new PersonalDetails("Branch","","Tester","Branch Tester",null,"","","","",null,"","","","","");
        (await staff.PutAsJsonAsync(root+"personal-details",details)).EnsureSuccessStatusCode();
        Assert.Equal("Branch Tester",(await staff.GetFromJsonAsync<JsonElement>(root+"personal-details")).GetProperty("displayName").GetString());
        var report = (await Read(manager)).GetProperty("entries").EnumerateArray().Single(e=>e.GetProperty("kind").GetString()=="Damage").GetProperty("id").GetGuid();
        var current=(await Read(manager)).GetProperty("stocks")[0].GetProperty("version").GetGuid();
        var removalUrl=root+"entries/"+report;
        Assert.Equal(HttpStatusCode.Conflict,(await manager.PatchAsJsonAsync(removalUrl,new ReviewInput("Removed",version))).StatusCode);
        (await manager.PatchAsJsonAsync(removalUrl,new ReviewInput("Removed",current))).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Conflict,(await manager.PatchAsJsonAsync(removalUrl,new ReviewInput("Removed",current))).StatusCode);
        (await staff.PutAsJsonAsync(root+"notifications/read",new {})).EnsureSuccessStatusCode();
        var warehouse = new Location { Code="WH-X",NormalizedCode="WH-X",Name="Warehouse",NormalizedName="WAREHOUSE",Type="Warehouse",Status="Active" };
        await factory.MutateAsync(async (db,_)=>{db.Locations.Add(warehouse);await db.SaveChangesAsync();});
        var order=new BranchController.WarehouseRequest(warehouse.Id,[new(sku,4)]);
        Assert.Equal(HttpStatusCode.Forbidden,(await staff.PostAsJsonAsync(root+"warehouse-requests",order)).StatusCode);
        (await manager.PostAsJsonAsync(root+"warehouse-requests",order)).EnsureSuccessStatusCode();
        using var verify = new ApplicationDbContext(factory.DatabaseOptions);
        Assert.Equal(1,(await verify.BranchStocks.SingleAsync()).Quantity);
        Assert.Equal("dark",(await verify.BranchMembers.FindAsync(users[1]))!.Theme);
        Assert.Equal("Branch Tester",(await verify.Users.FindAsync(users[1]))!.FullName);
        Assert.Empty((await Read(other)).GetProperty("entries").EnumerateArray());
    }
}
