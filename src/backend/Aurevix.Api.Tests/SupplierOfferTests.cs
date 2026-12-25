using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Aurevix.Api.Auth;
using Aurevix.Api.Modules.Admin.MasterData;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class SupplierOfferTests
{
    private static async Task<HttpClient> Login(AuthenticationFactory factory, ApplicationUser user)
    {
        var client = factory.NewClient();
        var login = await factory.LoginAsync(client, user);
        client.DefaultRequestHeaders.Authorization = new("Bearer", login.AccessToken);
        return client;
    }

    [Fact]
    public async Task SupplierOfferPaginationHandlesLargeOffsetsAndPreservesScopesAndFilters()
    {
        using var factory = new AuthenticationFactory();
        var supplier = await factory.CreateUserAsync("Supplier");
        var otherSupplier = await factory.CreateUserAsync("Supplier");
        var buyer = await factory.CreateUserAsync("PurchasingManager");
        using var ownerClient = await Login(factory, supplier);
        using var otherClient = await Login(factory, otherSupplier);
        using var buyerClient = await Login(factory, buyer);

        var skuIds = Enumerable.Range(1, 3).Select(_ => Guid.NewGuid()).ToArray();
        await factory.MutateAsync(
            async (db, _) =>
            {
                var category = new Category
                {
                    Id = Guid.NewGuid(),
                    Name = "Pagination Category",
                    NormalizedName = "PAGINATION CATEGORY",
                    Code = "PAGE",
                    NormalizedCode = "PAGE",
                };
                var unit = new Unit
                {
                    Id = Guid.NewGuid(),
                    Name = "Pagination Unit",
                    NormalizedName = "PAGINATION UNIT",
                    Code = "PU",
                    NormalizedCode = "PU",
                };
                db.AddRange(category, unit);
                for (var index = 0; index < skuIds.Length; index++)
                {
                    var product = new Product
                    {
                        Id = Guid.NewGuid(),
                        Name = $"Pagination Product {index + 1}",
                        CategoryId = category.Id,
                        Category = category,
                        BaseUnitId = unit.Id,
                        BaseUnit = unit,
                    };
                    db.Add(
                        new ProductSku
                        {
                            Id = skuIds[index],
                            ProductId = product.Id,
                            Product = product,
                            Sku = $"PAGE-SKU-{index + 1}",
                            NormalizedSku = $"PAGE-SKU-{index + 1}",
                        }
                    );
                }
                await db.SaveChangesAsync();
            }
        );

        foreach (var skuId in skuIds)
        {
            var created = await ownerClient.PostAsJsonAsync(
                "/api/supplier/offers",
                new
                {
                    productSkuId = skuId,
                    unitPrice = 12.50m,
                    availableQuantity = 8m,
                    validUntilUtc = (DateTimeOffset?)null,
                }
            );
            Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        }

        var firstPageResponse = await ownerClient.GetAsync("/api/supplier/offers?page=1&pageSize=2");
        Assert.Equal(HttpStatusCode.OK, firstPageResponse.StatusCode);
        var firstPage = await firstPageResponse.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(1, firstPage.GetProperty("page").GetInt32());
        Assert.Equal(2, firstPage.GetProperty("pageSize").GetInt32());
        Assert.Equal(3, firstPage.GetProperty("total").GetInt32());
        Assert.Equal(2, firstPage.GetProperty("items").GetArrayLength());

        var secondPage = await ownerClient.GetFromJsonAsync<JsonElement>("/api/supplier/offers?page=2&pageSize=2");
        Assert.Equal(2, secondPage.GetProperty("page").GetInt32());
        Assert.Equal(1, secondPage.GetProperty("items").GetArrayLength());

        var largePageResponse = await ownerClient.GetAsync("/api/supplier/offers?page=2147483647&pageSize=100");
        Assert.Equal(HttpStatusCode.OK, largePageResponse.StatusCode);
        var largePage = await largePageResponse.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(int.MaxValue, largePage.GetProperty("page").GetInt32());
        Assert.Equal(100, largePage.GetProperty("pageSize").GetInt32());
        Assert.Equal(3, largePage.GetProperty("total").GetInt32());
        Assert.Empty(largePage.GetProperty("items").EnumerateArray());

        var otherSupplierPage = await otherClient.GetFromJsonAsync<JsonElement>(
            "/api/supplier/offers?page=1&pageSize=2"
        );
        Assert.Equal(0, otherSupplierPage.GetProperty("total").GetInt32());
        Assert.Equal(
            HttpStatusCode.Forbidden,
            (await buyerClient.GetAsync("/api/supplier/offers?page=1&pageSize=2")).StatusCode
        );

        var matching = await buyerClient.GetFromJsonAsync<JsonElement>(
            $"/api/purchasing/supplier-offers?productSkuId={skuIds[1]}&supplierId={supplier.Id}"
        );
        Assert.Equal(1, matching.GetProperty("total").GetInt32());
        Assert.Equal(supplier.Id, matching.GetProperty("items")[0].GetProperty("supplierId").GetString());
    }

    [PostgresFact]
    public async Task SupplierOffersArePersistedVersionedAndIsolatedFromOtherSuppliers()
    {
        using var factory = new AuthenticationFactory(postgres: true);
        var supplier = await factory.CreateUserAsync("Supplier");
        var otherSupplier = await factory.CreateUserAsync("Supplier");
        var buyer = await factory.CreateUserAsync("PurchasingManager");
        using var ownerClient = await Login(factory, supplier);
        using var otherClient = await Login(factory, otherSupplier);
        using var buyerClient = await Login(factory, buyer);

        var skuId = Guid.NewGuid();
        await factory.MutateAsync(
            async (db, _) =>
            {
                var category = new Category
                {
                    Id = Guid.NewGuid(),
                    Name = "Offer Test Category",
                    NormalizedName = "OFFER TEST CATEGORY",
                    Code = "OFFERTEST",
                    NormalizedCode = "OFFERTEST",
                };
                var unit = new Unit
                {
                    Id = Guid.NewGuid(),
                    Name = "Offer Test Unit",
                    NormalizedName = "OFFER TEST UNIT",
                    Code = "OTU",
                    NormalizedCode = "OTU",
                };
                var product = new Product
                {
                    Id = Guid.NewGuid(),
                    Name = "Offer Test Product",
                    CategoryId = category.Id,
                    Category = category,
                    BaseUnitId = unit.Id,
                    BaseUnit = unit,
                };
                db.AddRange(
                    category,
                    unit,
                    product,
                    new ProductSku
                    {
                        Id = skuId,
                        ProductId = product.Id,
                        Product = product,
                        Sku = "OFFER-TEST-SKU",
                        NormalizedSku = "OFFER-TEST-SKU",
                    }
                );
                await db.SaveChangesAsync();
            }
        );

        var products = await ownerClient.GetFromJsonAsync<JsonElement>("/api/supplier/offers/products");
        Assert.Contains(products.EnumerateArray(), item => item.GetProperty("productSkuId").GetGuid() == skuId);

        var create = await ownerClient.PostAsJsonAsync(
            "/api/supplier/offers",
            new
            {
                productSkuId = skuId,
                unitPrice = 12.50m,
                availableQuantity = 8.250m,
                validUntilUtc = (DateTimeOffset?)null,
            }
        );
        create.EnsureSuccessStatusCode();
        var created = await create.Content.ReadFromJsonAsync<JsonElement>();
        var offerId = created.GetProperty("id").GetGuid();
        Assert.Equal(supplier.Id, created.GetProperty("supplierId").GetString());

        var duplicate = await ownerClient.PostAsJsonAsync(
            "/api/supplier/offers",
            new
            {
                productSkuId = skuId,
                unitPrice = 13m,
                availableQuantity = 1m,
                validUntilUtc = (DateTimeOffset?)null,
            }
        );
        Assert.Equal(HttpStatusCode.Conflict, duplicate.StatusCode);

        var ownerList = await ownerClient.GetFromJsonAsync<JsonElement>("/api/supplier/offers");
        Assert.Single(ownerList.GetProperty("items").EnumerateArray());
        var otherList = await otherClient.GetFromJsonAsync<JsonElement>("/api/supplier/offers");
        Assert.Empty(otherList.GetProperty("items").EnumerateArray());
        Assert.Equal(
            HttpStatusCode.NotFound,
            (await otherClient.GetAsync($"/api/supplier/offers/{offerId}/history")).StatusCode
        );

        using var buyerResponse = await buyerClient.GetAsync($"/api/purchasing/supplier-offers?productSkuId={skuId}");
        Assert.True(buyerResponse.IsSuccessStatusCode, await buyerResponse.Content.ReadAsStringAsync());
        var buyerList = (await buyerResponse.Content.ReadFromJsonAsync<JsonElement>());
        Assert.Equal(1, buyerList.GetProperty("total").GetInt32());
        Assert.Equal(supplier.Id, buyerList.GetProperty("items")[0].GetProperty("supplierId").GetString());
        Assert.Equal(
            HttpStatusCode.Forbidden,
            (await ownerClient.GetAsync("/api/purchasing/supplier-offers")).StatusCode
        );

        var update = await ownerClient.PutAsJsonAsync(
            $"/api/supplier/offers/{offerId}",
            new
            {
                version = 1,
                productSkuId = skuId,
                unitPrice = 14m,
                availableQuantity = 5m,
                validUntilUtc = (DateTimeOffset?)null,
            }
        );
        update.EnsureSuccessStatusCode();
        var history = await buyerClient.GetFromJsonAsync<JsonElement>(
            $"/api/purchasing/supplier-offers/{offerId}/history"
        );
        Assert.Equal(2, history.GetArrayLength());
        Assert.Equal(14m, history[0].GetProperty("unitPrice").GetDecimal());

        var stale = await ownerClient.PutAsJsonAsync(
            $"/api/supplier/offers/{offerId}",
            new
            {
                version = 1,
                productSkuId = skuId,
                unitPrice = 15m,
                availableQuantity = 5m,
                validUntilUtc = (DateTimeOffset?)null,
            }
        );
        Assert.Equal(HttpStatusCode.Conflict, stale.StatusCode);

        var withdraw = await ownerClient.PostAsJsonAsync(
            $"/api/supplier/offers/{offerId}/withdraw",
            new { version = 2 }
        );
        withdraw.EnsureSuccessStatusCode();
        var visibleAfterWithdraw = await buyerClient.GetFromJsonAsync<JsonElement>(
            $"/api/purchasing/supplier-offers?productSkuId={skuId}"
        );
        Assert.Equal(0, visibleAfterWithdraw.GetProperty("total").GetInt32());
        var finalHistory = await buyerClient.GetFromJsonAsync<JsonElement>(
            $"/api/purchasing/supplier-offers/{offerId}/history"
        );
        Assert.Equal(3, finalHistory.GetArrayLength());
        Assert.Equal("Withdrawn", finalHistory[0].GetProperty("status").GetString());
    }

    [PostgresFact]
    public async Task BuyerAvailabilityFilterExcludesUnknownAndZeroSupplierAvailability()
    {
        using var factory = new AuthenticationFactory(postgres: true);
        var supplier = await factory.CreateUserAsync("Supplier");
        var buyer = await factory.CreateUserAsync("PurchasingManager");
        using var ownerClient = await Login(factory, supplier);
        using var buyerClient = await Login(factory, buyer);
        var skuId = Guid.NewGuid();
        await factory.MutateAsync(
            async (db, _) =>
            {
                var category = new Category
                {
                    Id = Guid.NewGuid(),
                    Name = "Availability Category",
                    NormalizedName = "AVAILABILITY CATEGORY",
                    Code = "AVAIL",
                    NormalizedCode = "AVAIL",
                };
                var unit = new Unit
                {
                    Id = Guid.NewGuid(),
                    Name = "Availability Unit",
                    NormalizedName = "AVAILABILITY UNIT",
                    Code = "AVU",
                    NormalizedCode = "AVU",
                };
                var product = new Product
                {
                    Id = Guid.NewGuid(),
                    Name = "Availability Product",
                    CategoryId = category.Id,
                    Category = category,
                    BaseUnitId = unit.Id,
                    BaseUnit = unit,
                };
                db.AddRange(
                    category,
                    unit,
                    product,
                    new ProductSku
                    {
                        Id = skuId,
                        ProductId = product.Id,
                        Product = product,
                        Sku = "AVAIL-SKU",
                        NormalizedSku = "AVAIL-SKU",
                    }
                );
                await db.SaveChangesAsync();
            }
        );

        var created = await ownerClient.PostAsJsonAsync(
            "/api/supplier/offers",
            new
            {
                productSkuId = skuId,
                unitPrice = 2m,
                availableQuantity = (decimal?)null,
                validUntilUtc = (DateTimeOffset?)null,
            }
        );
        created.EnsureSuccessStatusCode();
        var offerId = (await created.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
        var unknownAvailability = await buyerClient.GetFromJsonAsync<JsonElement>(
            "/api/purchasing/supplier-offers?availableOnly=true"
        );
        Assert.Empty(unknownAvailability.GetProperty("items").EnumerateArray());

        var zero = await ownerClient.PutAsJsonAsync(
            $"/api/supplier/offers/{offerId}",
            new
            {
                version = 1,
                productSkuId = skuId,
                unitPrice = 2m,
                availableQuantity = 0m,
                validUntilUtc = (DateTimeOffset?)null,
            }
        );
        zero.EnsureSuccessStatusCode();
        var zeroAvailability = await buyerClient.GetFromJsonAsync<JsonElement>(
            "/api/purchasing/supplier-offers?availableOnly=true"
        );
        Assert.Empty(zeroAvailability.GetProperty("items").EnumerateArray());

        var positive = await ownerClient.PutAsJsonAsync(
            $"/api/supplier/offers/{offerId}",
            new
            {
                version = 2,
                productSkuId = skuId,
                unitPrice = 2m,
                availableQuantity = 4m,
                validUntilUtc = (DateTimeOffset?)null,
            }
        );
        positive.EnsureSuccessStatusCode();
        var available = await buyerClient.GetFromJsonAsync<JsonElement>(
            "/api/purchasing/supplier-offers?availableOnly=true"
        );
        Assert.Single(available.GetProperty("items").EnumerateArray());
    }
}
