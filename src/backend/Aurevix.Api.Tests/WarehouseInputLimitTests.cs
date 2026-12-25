using System.ComponentModel.DataAnnotations;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Reflection;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Warehouse;
using Aurevix.Api.Modules.Warehouse.Contracts;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Aurevix.Api.Tests;

/// <summary>
/// PostgreSQL rejects text that is longer than its column. The API must refuse such text first,
/// with a message the user can act on. SQLite does not check lengths, so these tests compare the
/// request limits with the mapped column sizes.
/// </summary>
public sealed class WarehouseInputLimitTests
{
    public static TheoryData<Type, string, Type, string> SavedText =>
        new()
        {
            { typeof(CreateStaffTaskInput), "Title", typeof(WarehouseStaffTask), "Title" },
            { typeof(CreateStaffTaskInput), "Detail", typeof(WarehouseStaffTask), "Detail" },
            { typeof(CreateStaffTaskInput), "ReferenceCode", typeof(WarehouseStaffTask), "ReferenceCode" },
            { typeof(CreateManagerInstructionInput), "Title", typeof(WarehouseManagerInstruction), "Title" },
            { typeof(CreateManagerInstructionInput), "Product", typeof(WarehouseManagerInstruction), "ProductName" },
            { typeof(CreateManagerInstructionInput), "Detail", typeof(WarehouseManagerInstruction), "Detail" },
            { typeof(CreateManagerInstructionInput), "Tag", typeof(WarehouseManagerInstruction), "Tag" },
            {
                typeof(CreateManagerInstructionInput),
                "ActionLabel",
                typeof(WarehouseManagerInstruction),
                "ActionLabel"
            },
            { typeof(CreateManagerInstructionInput), "Note", typeof(WarehouseManagerInstruction), "Note" },
            { typeof(CreateWarehouseExceptionInput), "Note", typeof(WarehouseExceptionRecord), "Notes" },
            { typeof(CreateWarehouseExceptionInput), "Source", typeof(WarehouseExceptionRecord), "Source" },
            { typeof(CreateWarehouseExceptionInput), "Severity", typeof(WarehouseExceptionRecord), "Severity" },
            { typeof(CreateWarehouseExceptionInput), "Location", typeof(WarehouseExceptionRecord), "Zone" },
            { typeof(CreateStockAdjustmentInput), "Reason", typeof(WarehouseStockAdjustment), "Reason" },
            { typeof(CreateStockAdjustmentInput), "Location", typeof(WarehouseStockAdjustment), "Location" },
            { typeof(CreateReplenishmentRequestInput), "Items", typeof(WarehouseReplenishmentRequest), "ItemsSummary" },
            { typeof(CreateReplenishmentRequestInput), "Notes", typeof(WarehouseReplenishmentRequest), "Notes" },
            { typeof(RejectBranchRequestInput), "Reason", typeof(WarehouseBranchRequest), "Remarks" },
            { typeof(ReportPickingDiscrepancyInput), "Note", typeof(WarehousePickingTask), "DiscrepancyNote" },
            { typeof(SubmitSopEvidenceInput), "EvidenceNote", typeof(WarehouseSopFinding), "EvidenceNote" },
            { typeof(CreateKpiRevisionRequestInput), "Reason", typeof(WarehouseKpiRevisionRequest), "Reason" },
            { typeof(CreateSupplyAdjustmentInput), "Reason", typeof(WarehouseSupplyAdjustmentRequest), "Reason" },
        };

    [Theory]
    [MemberData(nameof(SavedText))]
    public void Request_text_limits_fit_the_database_column(
        Type request,
        string requestField,
        Type entity,
        string column
    )
    {
        using var factory = new AuthenticationFactory();
        using var db = new ApplicationDbContext(factory.DatabaseOptions);
        var allowed = request.GetProperty(requestField)!.GetCustomAttribute<MaxLengthAttribute>()!.Length;
        var stored = db.Model.FindEntityType(entity)!.FindProperty(column)!.GetMaxLength()!.Value;

        Assert.True(allowed <= stored, $"{request.Name}.{requestField} allows {allowed}, the column stores {stored}.");
    }

    [Fact]
    public async Task Investigation_notes_cannot_grow_past_the_column()
    {
        await using var warehouse = await SignedInManager.CreateAsync();
        await warehouse.AddExceptionAsync(notes: new string('a', 900));

        var reply = await warehouse.Client.PostAsJsonAsync(
            "/api/warehouse/exceptions/EXC-LIMIT/notes",
            new { text = new string('b', 200) }
        );

        Assert.Equal(HttpStatusCode.BadRequest, reply.StatusCode);
        Assert.Contains("1,000 characters", await reply.Content.ReadAsStringAsync());
        var saved = await warehouse.FindExceptionAsync();
        Assert.Equal(new string('a', 900), saved.Notes);
        Assert.Equal("Open", saved.ManagerStatus);
    }

    [Fact]
    public async Task An_exception_with_long_notes_can_still_be_resolved()
    {
        await using var warehouse = await SignedInManager.CreateAsync();
        await warehouse.AddExceptionAsync(notes: new string('a', 900));

        var reply = await warehouse.Client.PostAsJsonAsync(
            "/api/warehouse/exceptions/EXC-LIMIT/resolve",
            new { text = "Repacked. " + new string('b', 190) }
        );

        Assert.Equal(HttpStatusCode.NoContent, reply.StatusCode);
        var saved = await warehouse.FindExceptionAsync();
        Assert.Equal("Resolved", saved.ManagerStatus);
        Assert.StartsWith(new string('a', 900) + " · Resolved: Repacked.", saved.Notes);
        Assert.Equal(1000, saved.Notes.Length);
    }

    [Fact]
    public async Task Long_product_names_do_not_break_a_relocation_or_a_receipt()
    {
        await using var warehouse = await SignedInManager.CreateAsync();
        await warehouse.AddStockAsync("SKU-1", "SKU-2");

        var relocation = await warehouse.Client.PostAsJsonAsync(
            "/api/warehouse/relocations",
            new
            {
                sku = "SKU-1",
                destLocationCode = "SHELF-1",
                qty = 1,
                assignedStaff = await warehouse.AddStaffAsync(),
            }
        );
        var request = await warehouse.Client.PostAsJsonAsync(
            "/api/warehouse/replenishment-requests",
            new { items = "Tea", quantities = "2 boxes" }
        );
        var reference = (await request.Content.ReadFromJsonAsync<ReplenishmentRequestDto>())!.Id;
        var receipt = await warehouse.Client.PostAsJsonAsync(
            "/api/warehouse/inbound-orders/receive",
            new
            {
                linkedReference = reference,
                supplierName = "Supplier",
                lines = new[] { "SKU-1", "SKU-2" }.Select(sku => new
                {
                    sku,
                    productName = "Tea",
                    orderedQty = 1,
                    receivedQty = 1,
                }),
            }
        );

        Assert.True(relocation.IsSuccessStatusCode, await relocation.Content.ReadAsStringAsync());
        Assert.True(receipt.IsSuccessStatusCode, await receipt.Content.ReadAsStringAsync());
    }

    private sealed class SignedInManager(AuthenticationFactory factory, HttpClient client) : IAsyncDisposable
    {
        public HttpClient Client => client;

        public static async Task<SignedInManager> CreateAsync()
        {
            var factory = new AuthenticationFactory();
            var client = factory.NewClient();
            var login = await factory.LoginAsync(client, await factory.CreateUserAsync("WarehouseManager"));
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", login.AccessToken);
            return new SignedInManager(factory, client);
        }

        public async Task<string> AddStaffAsync() => "@" + (await factory.CreateUserAsync("WarehouseStaff")).UserName;

        public Task AddExceptionAsync(string notes) =>
            SaveAsync(
                new WarehouseExceptionRecord
                {
                    Id = Guid.NewGuid(),
                    ExceptionCode = "EXC-LIMIT",
                    Sku = "SKU-1",
                    ProductName = "Tea",
                    ManagerStatus = "Open",
                    StaffStatus = "Pending Review",
                    Notes = notes,
                }
            );

        public async Task<WarehouseExceptionRecord> FindExceptionAsync()
        {
            await using var db = new ApplicationDbContext(factory.DatabaseOptions);
            return await db.WarehouseExceptionRecords.SingleAsync(x => x.ExceptionCode == "EXC-LIMIT");
        }

        public Task AddStockAsync(params string[] skus)
        {
            var zone = new WarehouseZone
            {
                Id = Guid.NewGuid(),
                Code = "Z1",
                NormalizedCode = "Z1",
                Name = "Zone 1",
            };
            var shelf = new WarehouseShelfLocation
            {
                Id = Guid.NewGuid(),
                Zone = zone,
                LocationCode = "SHELF-1",
                NormalizedLocationCode = "SHELF-1",
                Status = "Available",
            };
            var stock = skus.Select(sku => new WarehouseStockItem
            {
                Id = Guid.NewGuid(),
                Zone = zone,
                Sku = sku,
                NormalizedSku = sku,
                Barcode = sku,
                Name = new string('n', 200),
                StockQty = 5,
            });
            return SaveAsync([shelf, .. stock]);
        }

        private Task SaveAsync(params object[] rows) =>
            factory.MutateAsync(
                async (db, _) =>
                {
                    db.AddRange(rows);
                    await db.SaveChangesAsync();
                }
            );

        public ValueTask DisposeAsync()
        {
            client.Dispose();
            factory.Dispose();
            return ValueTask.CompletedTask;
        }
    }
}
