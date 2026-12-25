using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Aurevix.Api.Modules.Admin.MasterData;
using Aurevix.Api.Modules.Branch;
using Xunit;

namespace Aurevix.Api.Tests;

/// <summary>
/// A client can send a list with an empty item, for example "lines": [null]. The API must answer
/// 400 Bad Request. Without a check the code fails later and the user sees a server error.
/// </summary>
public sealed class EmptyListItemTests
{
    private static readonly Guid Order = Guid.NewGuid();

    public static TheoryData<string, string, object> Requests =>
        new()
        {
            {
                "WarehouseManager",
                "/api/warehouse/inbound-orders/receive",
                new
                {
                    linkedReference = "PO-1",
                    supplierName = "Supplier",
                    lines = new object?[] { null },
                }
            },
            {
                "BranchManager",
                "/api/branch/warehouse-requests",
                new { destinationId = Order, lines = new object?[] { null } }
            },
            {
                "Supplier",
                "/api/supplier/proposals",
                new
                {
                    version = 0,
                    submit = false,
                    lines = new object?[] { null },
                }
            },
            {
                "Supplier",
                $"/api/supplier/orders/{Order}/delivery-note",
                new { version = 1, lines = new object?[] { null } }
            },
        };

    [Theory]
    [MemberData(nameof(Requests))]
    public async Task An_empty_list_item_is_refused(string role, string path, object body)
    {
        using var factory = new AuthenticationFactory();
        var user = await factory.CreateUserAsync(role);
        if (role == "BranchManager")
            await AddBranchAsync(factory, user.Id);
        using var client = factory.NewClient();
        var login = await factory.LoginAsync(client, user);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", login.AccessToken);

        var reply = await client.PostAsJsonAsync(path, body);

        Assert.Equal(HttpStatusCode.BadRequest, reply.StatusCode);
    }

    private static Task AddBranchAsync(AuthenticationFactory factory, string userId) =>
        factory.MutateAsync(
            async (db, _) =>
            {
                Location Place(Guid id, string code, string type) =>
                    new()
                    {
                        Id = id,
                        Code = code,
                        Name = code,
                        NormalizedCode = code,
                        NormalizedName = code,
                        Type = type,
                        Status = "Active",
                    };
                var branch = Place(Guid.NewGuid(), "BRANCH-1", "Branch");
                db.AddRange(branch, Place(Order, "SITE-1", "Warehouse"));
                db.Add(new BranchMember { UserId = userId, LocationId = branch.Id });
                await db.SaveChangesAsync();
            }
        );
}
