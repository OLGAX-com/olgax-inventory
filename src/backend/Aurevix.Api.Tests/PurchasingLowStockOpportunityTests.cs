using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Admin.MasterData;
using Aurevix.Api.Modules.Supplier;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class PurchasingLowStockOpportunityTests
{
    private const string Opportunities = "/api/purchasing/low-stock-opportunities";
    private const string SupplierWorkspace = "/api/supplier/workspace";

    private static async Task<HttpClient> Login(AuthenticationFactory factory, ApplicationUser user)
    {
        var client = factory.NewClient();
        var login = await factory.LoginAsync(client, user);
        client.DefaultRequestHeaders.Authorization = new("Bearer", login.AccessToken);
        return client;
    }

    [Fact]
    public async Task BuyerSharesOnlyWithSelectedEligibleSupplierAndOwnerCanWithdraw()
    {
        using var factory = new AuthenticationFactory();
        var buyer = await factory.CreateUserAsync("PurchasingManager");
        var otherBuyer = await factory.CreateUserAsync("PurchasingManager");
        var supplier = await factory.CreateUserAsync("Supplier");
        var otherSupplier = await factory.CreateUserAsync("Supplier");
        var setup = await SeedAsync(factory, supplier.Id, includeOfferForSupplier: true);
        await SeedOfferAsync(factory, otherSupplier.Id, setup.SkuId);
        using var purchasing = await Login(factory, buyer);
        using var otherPurchasing = await Login(factory, otherBuyer);
        using var selectedSupplier = await Login(factory, supplier);
        using var unrelatedSupplier = await Login(factory, otherSupplier);

        Assert.Equal(HttpStatusCode.Forbidden, (await selectedSupplier.GetAsync(Opportunities)).StatusCode);
        Assert.Equal(
            HttpStatusCode.Forbidden,
            (await unrelatedSupplier.PostAsJsonAsync(Opportunities, new { })).StatusCode
        );
        var choices = await purchasing.GetFromJsonAsync<JsonElement>(
            $"{Opportunities}/eligible-suppliers?productSkuId={setup.SkuId}"
        );
        Assert.Equal(2, choices.GetArrayLength());
        Assert.Contains(choices.EnumerateArray(), item => item.GetProperty("supplierId").GetString() == supplier.Id);

        await using var beforeDb = new ApplicationDbContext(factory.DatabaseOptions);
        var beforeOrderCount = await beforeDb.PurchaseOrders.CountAsync();
        var beforeStock = await beforeDb
            .WarehouseStockItems.Where(x => x.Id == setup.StockId)
            .Select(x => new { x.StockQty, x.ReorderLevel })
            .SingleAsync();
        var share = await purchasing.PostAsJsonAsync(
            Opportunities,
            new
            {
                productSkuId = setup.SkuId,
                supplierId = supplier.Id,
                requiredQuantity = 37,
            }
        );
        Assert.Equal(HttpStatusCode.Created, share.StatusCode);
        var shared = await share.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(supplier.Id, shared.GetProperty("supplierId").GetString());
        Assert.Equal(setup.SkuId, shared.GetProperty("productSkuId").GetGuid());
        Assert.Equal(37, shared.GetProperty("requiredQuantity").GetInt32());
        Assert.StartsWith("LSO-", shared.GetProperty("reference").GetString());

        var firstWorkspace = await selectedSupplier.GetFromJsonAsync<JsonElement>(SupplierWorkspace);
        var firstOpportunity = Assert.Single(firstWorkspace.GetProperty("opportunities").EnumerateArray());
        Assert.Equal(setup.SkuId, firstOpportunity.GetProperty("productSkuId").GetGuid());
        Assert.Equal(37, firstOpportunity.GetProperty("requiredQuantity").GetInt32());
        Assert.DoesNotContain("physicalQuantity", firstOpportunity.ToString(), StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("reorderLevel", firstOpportunity.ToString(), StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("warehouse", firstOpportunity.ToString(), StringComparison.OrdinalIgnoreCase);
        Assert.Empty(
            (await unrelatedSupplier.GetFromJsonAsync<JsonElement>(SupplierWorkspace))
                .GetProperty("opportunities")
                .EnumerateArray()
        );
        await using var afterDb = new ApplicationDbContext(factory.DatabaseOptions);
        Assert.Equal(beforeOrderCount, await afterDb.PurchaseOrders.CountAsync());
        var afterStock = await afterDb
            .WarehouseStockItems.Where(x => x.Id == setup.StockId)
            .Select(x => new { x.StockQty, x.ReorderLevel })
            .SingleAsync();
        Assert.Equal(beforeStock, afterStock);

        var id = shared.GetProperty("id").GetGuid();
        Assert.Equal(
            HttpStatusCode.NotFound,
            (await otherPurchasing.PostAsync($"{Opportunities}/{id}/withdraw", null)).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.NoContent,
            (await purchasing.PostAsync($"{Opportunities}/{id}/withdraw", null)).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.NotFound,
            (await purchasing.PostAsync($"{Opportunities}/{id}/withdraw", null)).StatusCode
        );
        Assert.Empty(
            (await selectedSupplier.GetFromJsonAsync<JsonElement>(SupplierWorkspace))
                .GetProperty("opportunities")
                .EnumerateArray()
        );
        var events = (await selectedSupplier.GetFromJsonAsync<JsonElement>(SupplierWorkspace))
            .GetProperty("events")
            .EnumerateArray()
            .ToArray();
        Assert.Contains(events, item =>
            item.GetProperty("kind").GetString() == "Low-stock opportunity"
            && item.GetProperty("status").GetString() == "Withdrawn"
        );
    }

    [Fact]
    public async Task ShareRejectsMissingOfferInactiveSupplierInactiveSkuAndNonLowStockSku()
    {
        using var factory = new AuthenticationFactory();
        var buyer = await factory.CreateUserAsync("PurchasingManager");
        var supplier = await factory.CreateUserAsync("Supplier");
        var inactiveSupplier = await factory.CreateUserAsync("Supplier");
        var setup = await SeedAsync(factory, supplier.Id, includeOfferForSupplier: true);
        var noOffer = await SeedSecondSkuAsync(factory, setup);
        await factory.MutateAsync(
            async (db, _) =>
            {
                var user = await db.Users.SingleAsync(x => x.Id == inactiveSupplier.Id);
                user.IsActive = false;
                var stock = await db.WarehouseStockItems.SingleAsync(x => x.Id == setup.StockId);
                stock.StockQty = 20;
                stock.ReorderLevel = 8;
                await db.SaveChangesAsync();
            }
        );
        using var purchasing = await Login(factory, buyer);
        var common = new
        {
            productSkuId = setup.SkuId,
            supplierId = supplier.Id,
            requiredQuantity = 5,
        };
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (
                await purchasing.PostAsJsonAsync(
                    Opportunities,
                    new
                    {
                        productSkuId = setup.SkuId,
                        supplierId = supplier.Id,
                        requiredQuantity = 0,
                    }
                )
            ).StatusCode
        );
        Assert.Equal(HttpStatusCode.BadRequest, (await purchasing.PostAsJsonAsync(Opportunities, common)).StatusCode);
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (
                await purchasing.PostAsJsonAsync(
                    Opportunities,
                    new
                    {
                        productSkuId = setup.SkuId,
                        supplierId = inactiveSupplier.Id,
                        requiredQuantity = 5,
                    }
                )
            ).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (
                await purchasing.PostAsJsonAsync(
                    Opportunities,
                    new
                    {
                        productSkuId = setup.InactiveSkuId,
                        supplierId = supplier.Id,
                        requiredQuantity = 5,
                    }
                )
            ).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (
                await purchasing.PostAsJsonAsync(
                    Opportunities,
                    new
                    {
                        productSkuId = noOffer,
                        supplierId = supplier.Id,
                        requiredQuantity = 5,
                    }
                )
            ).StatusCode
        );
    }

    [Fact]
    public async Task DuplicateActiveShareIsRejectedAndWithdrawnShareCanBeRecreated()
    {
        using var factory = new AuthenticationFactory(concurrentBrowserRequests: true);
        var buyer = await factory.CreateUserAsync("PurchasingManager");
        var supplier = await factory.CreateUserAsync("Supplier");
        var setup = await SeedAsync(factory, supplier.Id, includeOfferForSupplier: true);
        using var purchasing = await Login(factory, buyer);
        var request = new
        {
            productSkuId = setup.SkuId,
            supplierId = supplier.Id,
            requiredQuantity = 9,
        };
        var attempts = await Task.WhenAll(
            purchasing.PostAsJsonAsync(Opportunities, request),
            purchasing.PostAsJsonAsync(Opportunities, request)
        );
        Assert.Equal(
            new[] { HttpStatusCode.Created, HttpStatusCode.Conflict },
            attempts.Select(x => x.StatusCode).OrderBy(x => x)
        );
        var first = attempts.Single(x => x.StatusCode == HttpStatusCode.Created);
        var firstId = (await first.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
        (await purchasing.PostAsync($"{Opportunities}/{firstId}/withdraw", null)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Created, (await purchasing.PostAsJsonAsync(Opportunities, request)).StatusCode);
    }

    private static async Task<SeedData> SeedAsync(
        AuthenticationFactory factory,
        string supplierId,
        bool includeOfferForSupplier
    )
    {
        var category = new Category
        {
            Id = Guid.NewGuid(),
            Name = "Opportunity Test Category",
            NormalizedName = "OPPORTUNITY TEST CATEGORY",
            Code = "OPTEST",
            NormalizedCode = "OPTEST",
        };
        var unit = new Unit
        {
            Id = Guid.NewGuid(),
            Name = "Each",
            NormalizedName = "EACH",
            Code = "EA",
            NormalizedCode = "EA",
        };
        var product = new Product
        {
            Id = Guid.NewGuid(),
            Name = "Opportunity Test Product",
            CategoryId = category.Id,
            Category = category,
            BaseUnitId = unit.Id,
            BaseUnit = unit,
        };
        var sku = new ProductSku
        {
            Id = Guid.NewGuid(),
            ProductId = product.Id,
            Product = product,
            Sku = "OP-TEST-SKU",
            NormalizedSku = "OP-TEST-SKU",
        };
        var inactiveProduct = new Product
        {
            Id = Guid.NewGuid(),
            Name = "Inactive Opportunity Product",
            CategoryId = category.Id,
            Category = category,
            BaseUnitId = unit.Id,
            BaseUnit = unit,
            Status = "Inactive",
        };
        var inactiveSku = new ProductSku
        {
            Id = Guid.NewGuid(),
            ProductId = inactiveProduct.Id,
            Product = inactiveProduct,
            Sku = "OP-INACTIVE-SKU",
            NormalizedSku = "OP-INACTIVE-SKU",
        };
        var zone = new WarehouseZone
        {
            Id = Guid.NewGuid(),
            WarehouseCode = "WH-OP",
            Code = "OP",
            NormalizedCode = "OP",
            Name = "Opportunity Zone",
            Category = "General",
            TotalCapacity = 50,
            Status = "Normal",
        };
        var stock = new WarehouseStockItem
        {
            Id = Guid.NewGuid(),
            WarehouseCode = zone.WarehouseCode,
            Sku = sku.Sku,
            NormalizedSku = sku.Sku,
            Name = product.Name,
            Category = category.Name,
            ZoneId = zone.Id,
            StockQty = 2,
            ReorderLevel = 8,
            MasterProductId = product.Id,
            MasterProductSkuId = sku.Id,
            UnitPriceLkr = 1m,
            UpdatedAtUtc = DateTimeOffset.UtcNow,
        };
        await factory.MutateAsync(
            async (db, _) =>
            {
                db.AddRange(category, unit, product, sku, inactiveProduct, inactiveSku, zone, stock);
                if (includeOfferForSupplier)
                    db.SupplierOffers.Add(
                        new SupplierOffer
                        {
                            SupplierId = supplierId,
                            ProductSkuId = sku.Id,
                            UnitPrice = 10m,
                            AvailableQuantity = 4m,
                            Status = "Active",
                            CurrencyCode = "LKR",
                            CreatedAtUtc = DateTimeOffset.UtcNow,
                            UpdatedAtUtc = DateTimeOffset.UtcNow,
                        }
                    );
                await db.SaveChangesAsync();
            }
        );
        return new SeedData(sku.Id, inactiveSku.Id, stock.Id);
    }

    private static async Task SeedOfferAsync(AuthenticationFactory factory, string supplierId, Guid skuId) =>
        await factory.MutateAsync(
            async (db, _) =>
            {
                db.SupplierOffers.Add(
                    new SupplierOffer
                    {
                        SupplierId = supplierId,
                        ProductSkuId = skuId,
                        UnitPrice = 12m,
                        AvailableQuantity = 3m,
                        Status = "Active",
                        CurrencyCode = "LKR",
                        CreatedAtUtc = DateTimeOffset.UtcNow,
                        UpdatedAtUtc = DateTimeOffset.UtcNow,
                    }
                );
                await db.SaveChangesAsync();
            }
        );

    private static async Task<Guid> SeedSecondSkuAsync(AuthenticationFactory factory, SeedData seed)
    {
        var id = Guid.NewGuid();
        await factory.MutateAsync(
            async (db, _) =>
            {
                var original = await db.ProductSkus.Include(x => x.Product).SingleAsync(x => x.Id == seed.SkuId);
                var product = new Product
                {
                    Id = Guid.NewGuid(),
                    Name = "No Offer Product",
                    CategoryId = original.Product.CategoryId,
                    BaseUnitId = original.Product.BaseUnitId,
                };
                db.Products.Add(product);
                db.ProductSkus.Add(
                    new ProductSku
                    {
                        Id = id,
                        ProductId = product.Id,
                        Product = product,
                        Sku = "OP-TEST-NO-OFFER",
                        NormalizedSku = "OP-TEST-NO-OFFER",
                    }
                );
                await db.SaveChangesAsync();
            }
        );
        return id;
    }

    private sealed record SeedData(Guid SkuId, Guid InactiveSkuId, Guid StockId);
}
