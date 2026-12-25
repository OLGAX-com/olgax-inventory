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

/// <summary>Editing a product must keep the SKU rows that stock and orders point to.</summary>
public sealed class AdminProductUpdateTests
{
    [Fact]
    public async Task Update_keeps_the_sku_rows_that_branch_stock_uses()
    {
        using var catalog = await ProductCatalog.CreateAsync();
        var before = await catalog.SkuIdsAsync();
        await catalog.AddBranchStockAsync(before["RICE-5"]);

        var reply = await catalog.UpdateAsync(
            name: "Rice (washed)",
            Variant("5 kg", "RICE-5"),
            Variant("10kg", "RICE-10-NEW"),
            Variant("25kg", "RICE-25")
        );

        Assert.Equal(HttpStatusCode.OK, reply.StatusCode);
        var after = await catalog.SkuIdsAsync();
        Assert.Equal(before["RICE"], after["RICE"]);
        Assert.Equal(before["RICE-5"], after["RICE-5"]);
        Assert.Equal(before["RICE-10"], after["RICE-10-NEW"]);
        Assert.Equal(4, after.Count);
    }

    [Fact]
    public async Task Removing_a_variant_that_is_in_use_is_refused_with_a_clear_message()
    {
        using var catalog = await ProductCatalog.CreateAsync();
        var before = await catalog.SkuIdsAsync();
        await catalog.AddBranchStockAsync(before["RICE-5"]);

        var reply = await catalog.UpdateAsync("Rice", Variant("10kg", "RICE-10"));

        Assert.Equal(HttpStatusCode.Conflict, reply.StatusCode);
        Assert.Contains("still used", await MessageAsync(reply));
        Assert.Equal(before, await catalog.SkuIdsAsync());
    }

    [Fact]
    public async Task Removing_an_unused_variant_deletes_its_sku()
    {
        using var catalog = await ProductCatalog.CreateAsync();

        var reply = await catalog.UpdateAsync("Rice", Variant("10kg", "RICE-10"));

        Assert.Equal(HttpStatusCode.OK, reply.StatusCode);
        Assert.Equal(["RICE", "RICE-10"], (await catalog.SkuIdsAsync()).Keys.Order());
    }

    [Fact]
    public async Task Two_variants_can_swap_their_sizes()
    {
        using var catalog = await ProductCatalog.CreateAsync();
        var before = await catalog.SkuIdsAsync();

        var reply = await catalog.UpdateAsync("Rice", Variant("10kg", "RICE-5"), Variant("5kg", "RICE-10"));

        Assert.Equal(HttpStatusCode.OK, reply.StatusCode);
        Assert.Equal(before, await catalog.SkuIdsAsync());
    }

    [Fact]
    public async Task An_empty_variant_entry_is_a_validation_error()
    {
        using var catalog = await ProductCatalog.CreateAsync();

        var reply = await catalog.UpdateAsync("Rice", [null]);

        Assert.Equal(HttpStatusCode.BadRequest, reply.StatusCode);
    }

    [Fact]
    public async Task An_empty_permission_entry_is_a_validation_error()
    {
        using var catalog = await ProductCatalog.CreateAsync();

        var reply = await catalog.Client.PutAsJsonAsync(
            "/api/admin/users/roles/BranchStaff/permissions",
            new { permissions = new object?[8] }
        );

        Assert.Equal(HttpStatusCode.BadRequest, reply.StatusCode);
    }

    private static object Variant(string size, string sku) =>
        new
        {
            size,
            sku,
            barcode = "",
        };

    private static async Task<string> MessageAsync(HttpResponseMessage reply) =>
        (await reply.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("message").GetString()!;

    /// <summary>One product "Rice" with two variants, and a signed-in Admin.</summary>
    private sealed class ProductCatalog(AuthenticationFactory factory, HttpClient client) : IDisposable
    {
        private readonly Guid productId = Guid.NewGuid();
        private readonly Guid categoryId = Guid.NewGuid();
        private readonly Guid unitId = Guid.NewGuid();

        public HttpClient Client => client;

        public static async Task<ProductCatalog> CreateAsync()
        {
            var factory = new AuthenticationFactory();
            var client = factory.NewClient();
            var admin = await factory.CreateUserAsync();
            var login = await factory.LoginAsync(client, admin);
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", login.AccessToken);
            var catalog = new ProductCatalog(factory, client);
            await catalog.SeedAsync();
            return catalog;
        }

        private async Task SeedAsync()
        {
            await using var db = new ApplicationDbContext(factory.DatabaseOptions);
            db.Add(
                new Category
                {
                    Id = categoryId,
                    Name = "Food",
                    NormalizedName = "FOOD",
                    Code = "FOOD",
                    NormalizedCode = "FOOD",
                }
            );
            db.Add(
                new Unit
                {
                    Id = unitId,
                    Name = "Bag",
                    NormalizedName = "BAG",
                    Code = "BAG",
                    NormalizedCode = "BAG",
                }
            );
            db.Add(
                new Product
                {
                    Id = productId,
                    Name = "Rice",
                    CategoryId = categoryId,
                    BaseUnitId = unitId,
                }
            );
            db.Add(NewSku("RICE", null));
            foreach (var size in new[] { "5", "10" })
            {
                var variant = new ProductVariant
                {
                    Id = Guid.NewGuid(),
                    ProductId = productId,
                    Size = $"{size}kg",
                    NormalizedSize = $"{size}KG",
                };
                db.Add(variant);
                db.Add(NewSku($"RICE-{size}", variant.Id));
            }
            await db.SaveChangesAsync();
        }

        private ProductSku NewSku(string sku, Guid? variantId) =>
            new()
            {
                Id = Guid.NewGuid(),
                ProductId = productId,
                VariantId = variantId,
                Sku = sku,
                NormalizedSku = sku,
            };

        public async Task<Dictionary<string, Guid>> SkuIdsAsync()
        {
            await using var db = new ApplicationDbContext(factory.DatabaseOptions);
            return await db.ProductSkus.Where(x => x.ProductId == productId).ToDictionaryAsync(x => x.Sku, x => x.Id);
        }

        public async Task AddBranchStockAsync(Guid skuId)
        {
            await using var db = new ApplicationDbContext(factory.DatabaseOptions);
            var branch = new Location
            {
                Id = Guid.NewGuid(),
                Code = "BR-1",
                NormalizedCode = "BR-1",
                Name = "Branch 1",
                NormalizedName = "BRANCH 1",
                Type = "Branch",
                Status = "Active",
            };
            db.Add(branch);
            db.Add(
                new BranchStock
                {
                    LocationId = branch.Id,
                    ProductSkuId = skuId,
                    Quantity = 4,
                }
            );
            await db.SaveChangesAsync();
        }

        public Task<HttpResponseMessage> UpdateAsync(string name, params object?[] variants) =>
            client.PutAsJsonAsync(
                $"/api/admin/products/{productId}",
                new
                {
                    name,
                    sku = "RICE",
                    categoryId,
                    brandId = (Guid?)null,
                    baseUnitId = unitId,
                    packaging = "",
                    status = "Active",
                    variants,
                    version = 1,
                }
            );

        public void Dispose()
        {
            client.Dispose();
            factory.Dispose();
        }
    }
}
