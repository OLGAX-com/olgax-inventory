using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Purchasing.Orders;
using Aurevix.Api.Modules.Purchasing.Orders.Contracts;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Aurevix.Api.Tests;

// Each test changes one value of a valid draft, so a failure shows exactly which rule broke.
public sealed class PurchaseOrderValidationTests
{
    private const string DraftsPath = "/api/purchasing/purchase-orders/drafts";

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    [InlineData(1_000_001)]
    public async Task Quantity_outside_the_allowed_range_is_rejected(int quantity)
    {
        using var factory = new AuthenticationFactory();
        using var client = await BuyerClientAsync(factory);

        using var response = await client.PostAsJsonAsync(DraftsPath, DraftWithLines(Line("prd-coffee", quantity)));

        var error = await SingleErrorAsync(response);
        Assert.Equal("Lines[0].Quantity", error.Key);
        await AssertNothingSavedAsync(factory);
    }

    [Theory]
    [InlineData(1)]
    [InlineData(1_000_000)]
    public async Task Smallest_and_largest_quantity_are_accepted(int quantity)
    {
        using var factory = new AuthenticationFactory();
        using var client = await BuyerClientAsync(factory);

        using var response = await client.PostAsJsonAsync(DraftsPath, DraftWithLines(Line("prd-coffee", quantity)));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var created = (await response.Content.ReadFromJsonAsync<PurchaseOrderResponse>())!;
        Assert.Equal(quantity, Assert.Single(created.Lines).Quantity);
    }

    [Fact]
    public async Task Draft_without_product_lines_is_rejected()
    {
        using var factory = new AuthenticationFactory();
        using var client = await BuyerClientAsync(factory);

        using var response = await client.PostAsJsonAsync(DraftsPath, DraftWithLines());

        var error = await SingleErrorAsync(response);
        Assert.Equal("Lines", error.Key);
        await AssertNothingSavedAsync(factory);
    }

    [Theory]
    [InlineData(50, true)]
    [InlineData(51, false)]
    public async Task Draft_accepts_at_most_fifty_product_lines(int lineCount, bool accepted)
    {
        using var factory = new AuthenticationFactory();
        var catalog = new CatalogWithManyProducts(lineCount);
        var lines = catalog.GetChoices().Products.Select(product => Line(product.Id)).ToArray();

        var errors = await CreateWithServiceAsync(factory, Draft(lines), catalog: catalog);

        Assert.Equal(accepted ? [] : ["lines"], errors.Keys);
    }

    [Theory]
    [InlineData(2000, true)]
    [InlineData(2001, false)]
    public async Task Notes_accept_at_most_two_thousand_characters(int length, bool accepted)
    {
        using var factory = new AuthenticationFactory();

        var errors = await CreateWithServiceAsync(factory, Draft(notes: new string('n', length)));

        Assert.Equal(accepted ? [] : ["notes"], errors.Keys);
        if (!accepted)
            Assert.Equal("Notes may not exceed 2,000 characters.", Assert.Single(errors["notes"]));
    }

    [Fact]
    public async Task Unknown_supplier_is_rejected()
    {
        using var factory = new AuthenticationFactory();
        using var client = await BuyerClientAsync(factory);

        using var response = await client.PostAsJsonAsync(DraftsPath, Draft(supplierId: "unknown-supplier"));

        var error = await SingleErrorAsync(response);
        Assert.Equal("supplierId", error.Key);
        Assert.Equal("Select an active supplier.", Assert.Single(error.Value));
    }

    [Fact]
    public async Task Unknown_warehouse_is_rejected()
    {
        using var factory = new AuthenticationFactory();
        using var client = await BuyerClientAsync(factory);

        using var response = await client.PostAsJsonAsync(DraftsPath, Draft(warehouseId: "unknown-warehouse"));

        var error = await SingleErrorAsync(response);
        Assert.Equal("warehouseId", error.Key);
        Assert.Equal("Select an active warehouse.", Assert.Single(error.Value));
    }

    [Fact]
    public async Task New_draft_with_the_same_product_twice_is_rejected()
    {
        using var factory = new AuthenticationFactory();
        using var client = await BuyerClientAsync(factory);

        using var response = await client.PostAsJsonAsync(
            DraftsPath,
            DraftWithLines(Line("prd-coffee"), Line("prd-oil"), Line("prd-coffee"))
        );

        var error = await SingleErrorAsync(response);
        Assert.Equal("lines[2].productId", error.Key);
        Assert.Equal(
            "This product is already in the order. Use one line for each product.",
            Assert.Single(error.Value)
        );
        await AssertNothingSavedAsync(factory);
    }

    [Fact]
    public async Task Draft_with_different_products_is_accepted()
    {
        using var factory = new AuthenticationFactory();
        using var client = await BuyerClientAsync(factory);

        using var response = await client.PostAsJsonAsync(
            DraftsPath,
            DraftWithLines(Line("prd-coffee"), Line("prd-oil"))
        );

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var created = (await response.Content.ReadFromJsonAsync<PurchaseOrderResponse>())!;
        Assert.Equal(["prd-coffee", "prd-oil"], created.Lines.Select(line => line.ProductId).Order());
    }

    [Fact]
    public async Task Rejected_duplicate_update_keeps_the_saved_draft_and_adds_no_revision()
    {
        using var factory = new AuthenticationFactory();
        using var client = await BuyerClientAsync(factory);
        using var createResponse = await client.PostAsJsonAsync(DraftsPath, DraftWithLines(Line("prd-coffee", 12)));
        var created = (await createResponse.Content.ReadFromJsonAsync<PurchaseOrderResponse>())!;

        using var response = await client.PutAsJsonAsync(
            $"{DraftsPath}/{created.Id}?revision=1",
            DraftWithLines(Line("prd-coffee", 5), Line("prd-coffee", 7))
        );

        Assert.Equal("lines[1].productId", (await SingleErrorAsync(response)).Key);
        var saved = (await client.GetFromJsonAsync<PurchaseOrderResponse>($"{DraftsPath}/{created.Id}"))!;
        Assert.Equal(1, saved.Revision);
        Assert.Equal(12, Assert.Single(saved.Lines).Quantity);
        var history = await client.GetFromJsonAsync<PurchaseOrderRevisionResponse[]>(
            $"{DraftsPath}/{created.Id}/revisions"
        );
        Assert.Single(history!);
    }

    [Fact]
    public async Task Older_draft_with_duplicates_and_a_past_date_can_be_opened_and_corrected()
    {
        using var factory = new AuthenticationFactory();
        using var client = await BuyerClientAsync(factory);
        using var createResponse = await client.PostAsJsonAsync(DraftsPath, DraftWithLines(Line("prd-coffee")));
        var created = (await createResponse.Content.ReadFromJsonAsync<PurchaseOrderResponse>())!;
        await factory.MutateAsync(
            async (database, _) =>
            {
                // Drafts saved before these rules existed can still contain such values.
                var order = await database.PurchaseOrders.SingleAsync(item => item.Id == created.Id);
                order.ExpectedDeliveryDate = new DateOnly(2001, 1, 1);
                database.PurchaseOrderLines.Add(
                    new PurchaseOrderLine
                    {
                        Id = Guid.NewGuid(),
                        PurchaseOrderId = order.Id,
                        ProductId = "prd-coffee",
                        ProductCodeSnapshot = "SKU-C01",
                        ProductNameSnapshot = "Coffee Beans 1kg",
                        UnitSnapshot = "bag",
                        Quantity = 3,
                    }
                );
                await database.SaveChangesAsync();
            }
        );

        var opened = (await client.GetFromJsonAsync<PurchaseOrderResponse>($"{DraftsPath}/{created.Id}"))!;
        using var corrected = await client.PutAsJsonAsync(
            $"{DraftsPath}/{created.Id}?revision={opened.Revision}",
            DraftWithLines(Line("prd-coffee", 4))
        );

        Assert.Equal(new DateOnly(2001, 1, 1), opened.ExpectedDeliveryDate);
        Assert.Equal(2, opened.Lines.Count);
        Assert.Equal(HttpStatusCode.OK, corrected.StatusCode);
    }

    // Sri Lanka is 5 hours 30 minutes ahead of UTC, so its new day starts at 18:30 UTC.
    [Theory]
    [InlineData("2026-12-25T18:29:59Z", "2026-12-24", false)]
    [InlineData("2026-12-25T18:29:59Z", "2026-12-25", true)]
    [InlineData("2026-12-25T18:30:00Z", "2026-12-25", false)]
    [InlineData("2026-12-25T18:30:00Z", "2026-12-26", true)]
    [InlineData("2026-12-25T18:30:00Z", "2027-06-01", true)]
    [InlineData("2026-12-25T18:30:00Z", null, true)]
    public async Task Expected_delivery_date_cannot_be_before_today_in_Sri_Lanka(
        string nowUtc,
        string? date,
        bool accepted
    )
    {
        using var factory = new AuthenticationFactory();
        var draft = Draft(expectedDeliveryDate: date is null ? null : DateOnly.Parse(date));

        var errors = await CreateWithServiceAsync(factory, draft, new FixedClock(DateTimeOffset.Parse(nowUtc)));

        Assert.Equal(accepted ? [] : ["expectedDeliveryDate"], errors.Keys);
    }

    [Fact]
    public async Task Update_with_a_past_delivery_date_is_rejected()
    {
        using var factory = new AuthenticationFactory();
        using var client = await BuyerClientAsync(factory);
        using var createResponse = await client.PostAsJsonAsync(DraftsPath, Draft());
        var created = (await createResponse.Content.ReadFromJsonAsync<PurchaseOrderResponse>())!;

        using var response = await client.PutAsJsonAsync(
            $"{DraftsPath}/{created.Id}?revision=1",
            Draft(expectedDeliveryDate: new DateOnly(2001, 1, 1))
        );

        var error = await SingleErrorAsync(response);
        Assert.Equal("expectedDeliveryDate", error.Key);
        Assert.Equal("Expected delivery date cannot be in the past.", Assert.Single(error.Value));
    }

    [Fact]
    public async Task Malformed_delivery_date_is_a_bad_request()
    {
        using var factory = new AuthenticationFactory();
        using var client = await BuyerClientAsync(factory);
        const string json = """
            { "supplierId": "sup-01", "warehouseId": "wh-kelaniya", "expectedDeliveryDate": "2026-02-31",
              "lines": [{ "productId": "prd-coffee", "quantity": 1 }] }
            """;

        using var response = await client.PostAsync(
            DraftsPath,
            new StringContent(json, Encoding.UTF8, "application/json")
        );

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        await AssertNothingSavedAsync(factory);
    }

    private static DraftPurchaseOrderLineRequest Line(string productId, int quantity = 1) =>
        new() { ProductId = productId, Quantity = quantity };

    private static DraftPurchaseOrderRequest DraftWithLines(params DraftPurchaseOrderLineRequest[] lines) =>
        Draft(lines);

    private static DraftPurchaseOrderRequest Draft(
        DraftPurchaseOrderLineRequest[]? lines = null,
        string supplierId = "sup-01",
        string warehouseId = "wh-kelaniya",
        DateOnly? expectedDeliveryDate = null,
        string? notes = null
    ) =>
        new()
        {
            SupplierId = supplierId,
            WarehouseId = warehouseId,
            ExpectedDeliveryDate = expectedDeliveryDate,
            Notes = notes,
            Lines = lines ?? [Line("prd-coffee")],
        };

    private static async Task<HttpClient> BuyerClientAsync(AuthenticationFactory factory)
    {
        var client = factory.NewClient();
        var login = await factory.LoginAsync(client, await factory.CreateUserAsync("PurchasingManager"));
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", login.AccessToken);
        return client;
    }

    // Calls the service directly, because the API host always uses the real clock.
    private static async Task<IDictionary<string, string[]>> CreateWithServiceAsync(
        AuthenticationFactory factory,
        DraftPurchaseOrderRequest draft,
        TimeProvider? clock = null,
        IPurchasingReferenceCatalog? catalog = null
    )
    {
        var buyer = await factory.CreateUserAsync("PurchasingManager");
        await using var database = new ApplicationDbContext(factory.DatabaseOptions);
        var service = new PurchaseOrderService(
            database,
            catalog ?? new DevelopmentPurchasingReferenceCatalog(),
            clock ?? TimeProvider.System
        );
        try
        {
            await service.CreateDraftAsync(buyer.Id, draft, CancellationToken.None);
            return new Dictionary<string, string[]>();
        }
        catch (PurchaseOrderValidationException error)
        {
            return error.Errors;
        }
    }

    private static async Task<KeyValuePair<string, string[]>> SingleErrorAsync(HttpResponseMessage response)
    {
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await response.Content.ReadFromJsonAsync<ValidationProblemDetails>();
        return Assert.Single(problem!.Errors);
    }

    private static async Task AssertNothingSavedAsync(AuthenticationFactory factory)
    {
        await using var database = new ApplicationDbContext(factory.DatabaseOptions);
        Assert.False(await database.PurchaseOrders.AnyAsync());
        Assert.False(await database.PurchaseOrderRevisions.AnyAsync());
    }

    private sealed class CatalogWithManyProducts(int productCount) : IPurchasingReferenceCatalog
    {
        private readonly PurchasingReferenceChoices choices = new(
            [new SupplierChoice("sup-01", "Supplier", true)],
            [new WarehouseChoice("wh-kelaniya", "Warehouse", true)],
            [
                .. Enumerable
                    .Range(1, productCount)
                    .Select(number => new ProductChoice(
                        $"product-{number}",
                        $"SKU-{number}",
                        $"Product {number}",
                        "unit",
                        true
                    )),
            ],
            true
        );

        public bool IsAvailable => true;

        public PurchasingReferenceChoices GetChoices() => choices;

        public bool TryGetSupplier(string id, out SupplierChoice value) =>
            (value = choices.Suppliers.FirstOrDefault(item => item.Id == id)!) is not null;

        public bool TryGetWarehouse(string id, out WarehouseChoice value) =>
            (value = choices.Warehouses.FirstOrDefault(item => item.Id == id)!) is not null;

        public bool TryGetProduct(string id, out ProductChoice value) =>
            (value = choices.Products.FirstOrDefault(item => item.Id == id)!) is not null;
    }
}
