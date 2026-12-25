using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Aurevix.Api.Data;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class AdminMasterDataTests
{
    private static void Authenticate(HttpClient client, string token) =>
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);

    [Fact]
    public async Task Master_data_is_admin_only_and_writes_business_audit_events()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/admin/locations")).StatusCode);
        var supplier = await factory.CreateUserAsync("Supplier");
        Authenticate(client, (await factory.LoginAsync(client, supplier)).AccessToken);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/admin/products")).StatusCode);
        var admin = await factory.CreateUserAsync();
        Authenticate(client, (await factory.LoginAsync(client, admin)).AccessToken);

        var location = await client.PostAsJsonAsync(
            "/api/admin/locations",
            new
            {
                name = "Test Branch",
                type = "Branch",
                status = "Active",
                code = "",
                parentId = (Guid?)null,
                address = "",
                description = "",
            }
        );
        Assert.Equal(HttpStatusCode.Created, location.StatusCode);
        var category = await client.PostAsJsonAsync(
            "/api/admin/references/categories",
            new
            {
                name = "Beverages",
                code = "BEV",
                status = "Active",
                description = "",
                version = 0,
            }
        );
        var unit = await client.PostAsJsonAsync(
            "/api/admin/references/units",
            new
            {
                name = "Each",
                code = "EA",
                status = "Active",
                measurementType = "Count",
                conversion = "",
                description = "",
                version = 0,
            }
        );
        Assert.Equal(HttpStatusCode.Created, category.StatusCode);
        Assert.Equal(HttpStatusCode.Created, unit.StatusCode);
        var categoryId = (await category.Content.ReadFromJsonAsync<ReferenceBody>())!.Id;
        var unitId = (await unit.Content.ReadFromJsonAsync<ReferenceBody>())!.Id;
        var product = await client.PostAsJsonAsync(
            "/api/admin/products",
            new
            {
                name = "Tea",
                sku = "TEA-1",
                categoryId,
                brandId = (Guid?)null,
                baseUnitId = unitId,
                packaging = "Box",
                status = "Active",
                variants = new[]
                {
                    new
                    {
                        size = "Small",
                        sku = "TEA-1-S",
                        barcode = "",
                    },
                },
                version = 0,
            }
        );
        Assert.Equal(HttpStatusCode.Created, product.StatusCode);

        using var db = new ApplicationDbContext(factory.DatabaseOptions);
        Assert.Equal(1, await db.Products.CountAsync());
        Assert.Equal(2, await db.ProductSkus.CountAsync());
        Assert.Contains(await db.AuditEvents.Select(x => x.Code).ToListAsync(), code => code == "LocationCreated");
        Assert.Contains(await db.AuditEvents.Select(x => x.Code).ToListAsync(), code => code == "ProductCreated");
        using var auditPage = await client.GetAsync("/api/admin/audit-events?period=all&category=catalog");
        Assert.Equal(HttpStatusCode.OK, auditPage.StatusCode);
        var auditBody = await auditPage.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        Assert.Contains(auditBody.GetProperty("items").EnumerateArray(), item =>
            item.GetProperty("code").GetString() == "ProductCreated"
            && item.GetProperty("category").GetString() == "catalog"
        );
    }

    [Fact]
    public async Task Product_skus_are_unique_across_base_and_variants_and_reference_dependencies_block_deactivation()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var admin = await factory.CreateUserAsync();
        Authenticate(client, (await factory.LoginAsync(client, admin)).AccessToken);
        var categoryResponse = await client.PostAsJsonAsync(
            "/api/admin/references/categories",
            new
            {
                name = "Food",
                code = "FOOD",
                status = "Active",
                description = "",
                version = 0,
            }
        );
        var unitResponse = await client.PostAsJsonAsync(
            "/api/admin/references/units",
            new
            {
                name = "Kilogram",
                code = "KG",
                status = "Active",
                measurementType = "Weight",
                conversion = "",
                description = "",
                version = 0,
            }
        );
        var category = (await categoryResponse.Content.ReadFromJsonAsync<ReferenceBody>())!;
        var unit = (await unitResponse.Content.ReadFromJsonAsync<ReferenceBody>())!;
        var payload = new
        {
            name = "Rice",
            sku = "RICE",
            categoryId = category.Id,
            brandId = (Guid?)null,
            baseUnitId = unit.Id,
            packaging = "",
            status = "Active",
            variants = new[]
            {
                new
                {
                    size = "5kg",
                    sku = "RICE-5",
                    barcode = "",
                },
            },
            version = 0,
        };
        Assert.Equal(HttpStatusCode.Created, (await client.PostAsJsonAsync("/api/admin/products", payload)).StatusCode);
        var duplicate = new
        {
            name = "Rice 2",
            sku = "OTHER",
            categoryId = category.Id,
            brandId = (Guid?)null,
            baseUnitId = unit.Id,
            packaging = "",
            status = "Active",
            variants = new[]
            {
                new
                {
                    size = "10kg",
                    sku = "rice-5",
                    barcode = "",
                },
            },
            version = 0,
        };
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (await client.PostAsJsonAsync("/api/admin/products", duplicate)).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.Conflict,
            (
                await client.PatchAsJsonAsync(
                    $"/api/admin/references/categories/{category.Id}/status",
                    new { status = "Inactive", version = category.Version }
                )
            ).StatusCode
        );
    }

    [PostgresFact]
    public async Task PostgreSQL_master_data_enforces_admin_scope_hierarchy_versions_and_a09_details()
    {
        using var factory = new AuthenticationFactory(postgres: true);
        foreach (
            var role in new[]
            {
                "BranchManager",
                "BranchStaff",
                "PurchasingManager",
                "WarehouseManager",
                "WarehouseStaff",
                "Supplier",
            }
        )
        {
            using var otherClient = factory.NewClient();
            var other = await factory.CreateUserAsync(role);
            Authenticate(otherClient, (await factory.LoginAsync(otherClient, other)).AccessToken);
            Assert.Equal(HttpStatusCode.Forbidden, (await otherClient.GetAsync("/api/admin/locations")).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await otherClient.GetAsync("/api/admin/products")).StatusCode);
        }

        using var client = factory.NewClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/admin/locations")).StatusCode);
        var admin = await factory.CreateUserAsync();
        Authenticate(client, (await factory.LoginAsync(client, admin)).AccessToken);
        var branchReply = await client.PostAsJsonAsync(
            "/api/admin/locations",
            new
            {
                name = "Postgres Branch",
                type = "Branch",
                status = "Active",
                parentId = (Guid?)null,
                address = "",
                code = "",
                description = "",
            }
        );
        Assert.Equal(HttpStatusCode.Created, branchReply.StatusCode);
        var branch = (await branchReply.Content.ReadFromJsonAsync<LocationBody>())!;
        var warehouseReply = await client.PostAsJsonAsync(
            "/api/admin/locations",
            new
            {
                name = "Postgres Warehouse",
                type = "Warehouse",
                status = "Active",
                parentId = branch.Id,
                address = "",
                code = "",
                description = "",
            }
        );
        Assert.Equal(HttpStatusCode.Created, warehouseReply.StatusCode);
        var warehouse = (await warehouseReply.Content.ReadFromJsonAsync<LocationBody>())!;
        var storageReply = await client.PostAsJsonAsync(
            "/api/admin/locations",
            new
            {
                name = "Postgres Storage",
                type = "Storage",
                status = "Active",
                parentId = branch.Id,
                address = "",
                code = "",
                description = "",
            }
        );
        Assert.Equal(HttpStatusCode.Created, storageReply.StatusCode);
        var invalidStorageParent = await client.PostAsJsonAsync(
            "/api/admin/locations",
            new
            {
                name = "Invalid Storage",
                type = "Storage",
                status = "Active",
                parentId = warehouse.Id,
                address = "",
                code = "",
                description = "",
            }
        );
        Assert.Equal(HttpStatusCode.BadRequest, invalidStorageParent.StatusCode);
        var cycle = await client.PutAsJsonAsync(
            $"/api/admin/locations/{branch.Id}",
            new
            {
                name = branch.Name,
                type = branch.Type,
                status = branch.Status,
                parentId = warehouse.Id,
                address = branch.Address,
                code = branch.Code,
                version = branch.Version,
            }
        );
        Assert.Equal(HttpStatusCode.BadRequest, cycle.StatusCode);
        var updateLocation = await client.PutAsJsonAsync(
            $"/api/admin/locations/{warehouse.Id}",
            new
            {
                name = "Updated Warehouse",
                type = warehouse.Type,
                status = warehouse.Status,
                parentId = branch.Id,
                address = "Updated",
                code = warehouse.Code,
                version = warehouse.Version,
            }
        );
        Assert.Equal(HttpStatusCode.OK, updateLocation.StatusCode);
        var updatedWarehouse = (await updateLocation.Content.ReadFromJsonAsync<LocationBody>())!;
        var staleLocation = await client.PutAsJsonAsync(
            $"/api/admin/locations/{warehouse.Id}",
            new
            {
                name = "Stale Warehouse",
                type = warehouse.Type,
                status = warehouse.Status,
                parentId = branch.Id,
                address = "",
                code = warehouse.Code,
                version = warehouse.Version,
            }
        );
        Assert.Equal(HttpStatusCode.Conflict, staleLocation.StatusCode);

        var categoryReply = await client.PostAsJsonAsync(
            "/api/admin/references/categories",
            new
            {
                name = "Postgres Category",
                code = "PGCAT",
                description = "",
                status = "Active",
                version = 0,
            }
        );
        var brandReply = await client.PostAsJsonAsync(
            "/api/admin/references/brands",
            new
            {
                name = "Postgres Brand",
                code = "PGBRAND",
                description = "",
                status = "Active",
                version = 0,
            }
        );
        var unitReply = await client.PostAsJsonAsync(
            "/api/admin/references/units",
            new
            {
                name = "Postgres Unit",
                code = "PGUNIT",
                description = "",
                status = "Active",
                measurementType = "Count",
                conversion = "",
                version = 0,
            }
        );
        Assert.Equal(HttpStatusCode.Created, categoryReply.StatusCode);
        Assert.Equal(HttpStatusCode.Created, brandReply.StatusCode);
        Assert.Equal(HttpStatusCode.Created, unitReply.StatusCode);
        var category = (await categoryReply.Content.ReadFromJsonAsync<ReferenceBody>())!;
        var brand = (await brandReply.Content.ReadFromJsonAsync<ReferenceBody>())!;
        var unit = (await unitReply.Content.ReadFromJsonAsync<ReferenceBody>())!;
        var updateReference = await client.PutAsJsonAsync(
            $"/api/admin/references/categories/{category.Id}",
            new
            {
                name = "Updated Category",
                code = "PGCAT",
                description = "",
                status = "Active",
                version = category.Version,
            }
        );
        Assert.Equal(HttpStatusCode.OK, updateReference.StatusCode);
        var updatedBrandReply = await client.PutAsJsonAsync(
            $"/api/admin/references/brands/{brand.Id}",
            new
            {
                name = "Updated Brand",
                code = "PGBRAND",
                description = "",
                status = "Active",
                version = brand.Version,
            }
        );
        var updatedUnitReply = await client.PutAsJsonAsync(
            $"/api/admin/references/units/{unit.Id}",
            new
            {
                name = "Updated Unit",
                code = "PGUNIT",
                description = "",
                status = "Active",
                measurementType = "Weight",
                conversion = "1 unit",
                version = unit.Version,
            }
        );
        Assert.Equal(HttpStatusCode.OK, updatedBrandReply.StatusCode);
        Assert.Equal(HttpStatusCode.OK, updatedUnitReply.StatusCode);
        var productReply = await client.PostAsJsonAsync(
            "/api/admin/products",
            new
            {
                name = "Postgres Product",
                sku = "PG-PRODUCT",
                categoryId = category.Id,
                brandId = brand.Id,
                baseUnitId = unit.Id,
                packaging = "",
                status = "Active",
                variants = new[]
                {
                    new
                    {
                        size = "Small",
                        sku = "PG-PRODUCT-S",
                        barcode = "",
                    },
                },
                version = 0,
            }
        );
        Assert.Equal(HttpStatusCode.Created, productReply.StatusCode);
        var product = (await productReply.Content.ReadFromJsonAsync<ProductBody>())!;
        var productUpdate = await client.PutAsJsonAsync(
            $"/api/admin/products/{product.Id}",
            new
            {
                name = "Updated Product",
                sku = product.Sku,
                categoryId = category.Id,
                brandId = brand.Id,
                baseUnitId = unit.Id,
                packaging = "Bag",
                status = "Active",
                variants = new[]
                {
                    new
                    {
                        size = "Large",
                        sku = "PG-PRODUCT-L",
                        barcode = "",
                    },
                },
                version = product.Version,
            }
        );
        Assert.Equal(HttpStatusCode.OK, productUpdate.StatusCode);
        var updatedProduct = (await productUpdate.Content.ReadFromJsonAsync<ProductBody>())!;
        Assert.Equal(2, updatedProduct.Version);
        Assert.Equal("PG-PRODUCT-L", Assert.Single(updatedProduct.Variants).Sku);
        var staleProduct = await client.PutAsJsonAsync(
            $"/api/admin/products/{product.Id}",
            new
            {
                name = "Stale Product",
                sku = product.Sku,
                categoryId = category.Id,
                brandId = brand.Id,
                baseUnitId = unit.Id,
                packaging = "",
                status = "Active",
                variants = Array.Empty<object>(),
                version = product.Version,
            }
        );
        Assert.Equal(HttpStatusCode.Conflict, staleProduct.StatusCode);
        var inUse = await client.PatchAsJsonAsync(
            $"/api/admin/references/categories/{category.Id}/status",
            new { status = "Inactive", version = category.Version + 1 }
        );
        Assert.Equal(HttpStatusCode.Conflict, inUse.StatusCode);
        Assert.Equal(
            HttpStatusCode.Conflict,
            (
                await client.PatchAsJsonAsync(
                    $"/api/admin/references/brands/{brand.Id}/status",
                    new { status = "Inactive", version = brand.Version + 1 }
                )
            ).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.Conflict,
            (
                await client.PatchAsJsonAsync(
                    $"/api/admin/references/units/{unit.Id}/status",
                    new { status = "Inactive", version = unit.Version + 1 }
                )
            ).StatusCode
        );
        var duplicateVariantSku = await client.PostAsJsonAsync(
            "/api/admin/products",
            new
            {
                name = "Duplicate SKU",
                sku = "OTHER-SKU",
                categoryId = category.Id,
                brandId = brand.Id,
                baseUnitId = unit.Id,
                packaging = "",
                status = "Active",
                variants = new[]
                {
                    new
                    {
                        size = "Large",
                        sku = "pg-product",
                        barcode = "",
                    },
                },
                version = 0,
            }
        );
        Assert.Equal(HttpStatusCode.BadRequest, duplicateVariantSku.StatusCode);

        var auditList = await client.GetFromJsonAsync<JsonElement>(
            "/api/admin/audit-events?period=all&category=catalog"
        );
        var createdEvent = auditList
            .GetProperty("items")
            .EnumerateArray()
            .Single(x => x.GetProperty("code").GetString() == "ProductCreated");
        var auditId = createdEvent.GetProperty("id").GetString();
        var auditDetails = await client.GetFromJsonAsync<JsonElement>($"/api/admin/audit-events/{auditId}");
        Assert.Contains(auditDetails.GetProperty("changedFields").EnumerateArray(), x => x.GetString() == "variants");
        using (var database = new ApplicationDbContext(factory.DatabaseOptions))
        {
            Assert.Equal(1, await database.Products.CountAsync());
            Assert.Equal(2, await database.ProductSkus.CountAsync());
            Assert.Equal(3, await database.Locations.CountAsync());
            Assert.Equal(branch.Id, (await database.Locations.SingleAsync(x => x.Type == "Storage")).ParentLocationId);
            Assert.Equal("Updated Warehouse", (await database.Locations.SingleAsync(x => x.Id == warehouse.Id)).Name);
            Assert.Equal(product.Id, (await database.Products.SingleAsync()).Id);
            Assert.Equal("Updated Product", (await database.Products.SingleAsync()).Name);
            Assert.False(database.Database.HasPendingModelChanges());
        }
        await client.PostAsync("/api/auth/logout", null);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/admin/products")).StatusCode);
        factory.Dispose();
        Assert.Null(factory.CleanupFailure);
        Assert.False(factory.DisposableDatabaseExists());
    }

    [PostgresFact]
    public async Task PostgreSQL_concurrent_duplicate_skus_create_one_atomic_product_and_audit()
    {
        using var factory = new AuthenticationFactory(postgres: true);
        using var adminClient = factory.NewClient();
        var admin = await factory.CreateUserAsync();
        Authenticate(adminClient, (await factory.LoginAsync(adminClient, admin)).AccessToken);
        var category = (
            await (
                await adminClient.PostAsJsonAsync(
                    "/api/admin/references/categories",
                    new
                    {
                        name = "Concurrent Category",
                        code = "CONCAT",
                        description = "",
                        status = "Active",
                        version = 0,
                    }
                )
            ).Content.ReadFromJsonAsync<ReferenceBody>()
        )!;
        var unit = (
            await (
                await adminClient.PostAsJsonAsync(
                    "/api/admin/references/units",
                    new
                    {
                        name = "Concurrent Unit",
                        code = "CONUNIT",
                        description = "",
                        status = "Active",
                        measurementType = "Count",
                        conversion = "",
                        version = 0,
                    }
                )
            ).Content.ReadFromJsonAsync<ReferenceBody>()
        )!;
        using var firstClient = factory.NewClient();
        using var secondClient = factory.NewClient();
        Authenticate(firstClient, (await factory.LoginAsync(firstClient, admin)).AccessToken);
        Authenticate(secondClient, (await factory.LoginAsync(secondClient, admin)).AccessToken);
        var payloadA = new
        {
            name = "Concurrent A",
            sku = "SHARED-SKU",
            categoryId = category.Id,
            brandId = (Guid?)null,
            baseUnitId = unit.Id,
            packaging = "",
            status = "Active",
            variants = Array.Empty<object>(),
            version = 0,
        };
        var payloadB = new
        {
            name = "Concurrent B",
            sku = "shared-sku",
            categoryId = category.Id,
            brandId = (Guid?)null,
            baseUnitId = unit.Id,
            packaging = "",
            status = "Active",
            variants = Array.Empty<object>(),
            version = 0,
        };
        var replies = await Task.WhenAll(
            firstClient.PostAsJsonAsync("/api/admin/products", payloadA),
            secondClient.PostAsJsonAsync("/api/admin/products", payloadB)
        );
        Assert.Single(replies, response => response.StatusCode == HttpStatusCode.Created);
        Assert.All(replies.Where(response => response.StatusCode != HttpStatusCode.Created), response =>
            Assert.True(response.StatusCode is HttpStatusCode.BadRequest or HttpStatusCode.Conflict)
        );
        using (var database = new ApplicationDbContext(factory.DatabaseOptions))
        {
            Assert.Equal(1, await database.Products.CountAsync());
            Assert.Equal(1, await database.ProductSkus.CountAsync());
            Assert.Equal(1, await database.AuditEvents.CountAsync(x => x.Code == "ProductCreated"));
        }
        factory.Dispose();
        Assert.Null(factory.CleanupFailure);
        Assert.False(factory.DisposableDatabaseExists());
    }

    [PostgresFact]
    public async Task PostgreSQL_master_data_mutation_rolls_back_if_atomic_audit_insert_fails()
    {
        using var factory = new AuthenticationFactory(postgres: true);
        using var client = factory.NewClient();
        var admin = await factory.CreateUserAsync();
        Authenticate(client, (await factory.LoginAsync(client, admin)).AccessToken);
        var category = (
            await (
                await client.PostAsJsonAsync(
                    "/api/admin/references/categories",
                    new
                    {
                        name = "Rollback Category",
                        code = "ROLLBACK",
                        description = "",
                        status = "Active",
                        version = 0,
                    }
                )
            ).Content.ReadFromJsonAsync<ReferenceBody>()
        )!;
        var unit = (
            await (
                await client.PostAsJsonAsync(
                    "/api/admin/references/units",
                    new
                    {
                        name = "Rollback Unit",
                        code = "ROLLUNIT",
                        description = "",
                        status = "Active",
                        measurementType = "Count",
                        conversion = "",
                        version = 0,
                    }
                )
            ).Content.ReadFromJsonAsync<ReferenceBody>()
        )!;
        factory.FailAuditWrites = true;
        var response = await client.PostAsJsonAsync(
            "/api/admin/products",
            new
            {
                name = "Rollback Product",
                sku = "ROLL-PRODUCT",
                categoryId = category.Id,
                brandId = (Guid?)null,
                baseUnitId = unit.Id,
                packaging = "",
                status = "Active",
                variants = new[]
                {
                    new
                    {
                        size = "Small",
                        sku = "ROLL-PRODUCT-S",
                        barcode = "",
                    },
                },
                version = 0,
            }
        );
        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
        using (var database = new ApplicationDbContext(factory.DatabaseOptions))
        {
            Assert.Empty(await database.Products.ToListAsync());
            Assert.Empty(await database.ProductVariants.ToListAsync());
            Assert.Empty(await database.ProductSkus.ToListAsync());
            // The login event and the two successful reference creations remain; the failed product + audit transaction adds neither.
            Assert.Equal(3, await database.AuditEvents.CountAsync());
        }
        factory.Dispose();
        Assert.Null(factory.CleanupFailure);
        Assert.False(factory.DisposableDatabaseExists());
    }

    private sealed record ReferenceBody(Guid Id, int Version);

    private sealed record LocationBody(
        Guid Id,
        string Code,
        string Name,
        string Type,
        string Status,
        Guid? ParentId,
        string Address,
        string Description,
        int Version
    );

    private sealed record ProductBody(
        Guid Id,
        string Name,
        string Sku,
        Guid CategoryId,
        Guid? BrandId,
        Guid BaseUnitId,
        string Packaging,
        string Status,
        ProductVariantBody[] Variants,
        int Version
    );

    private sealed record ProductVariantBody(string Size, string Sku, string Barcode);
}
