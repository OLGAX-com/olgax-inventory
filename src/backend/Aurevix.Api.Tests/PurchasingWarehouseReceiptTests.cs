using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Aurevix.Api.Modules.Admin.MasterData;
using Aurevix.Api.Modules.Branch;
using Aurevix.Api.Modules.Purchasing.Orders;
using Aurevix.Api.Modules.Purchasing.Orders.Contracts;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class PurchasingWarehouseReceiptTests
{
    [Fact]
    public async Task PurchasingManagerCanReadOnlyWarehouseReceiptsForTheirOrders()
    {
        using var factory = new AuthenticationFactory();
        using var buyer = factory.NewClient();
        var purchasingUser = await factory.CreateUserAsync("PurchasingManager");
        await AuthenticateAsync(factory, buyer, purchasingUser);

        var orderId = Guid.NewGuid();
        var receiptId = Guid.NewGuid();
        await factory.MutateAsync(
            async (database, _) =>
            {
                database.PurchaseOrders.Add(
                    new PurchaseOrder
                    {
                        Id = orderId,
                        Reference = "POD-RECEIPT-01",
                        SupplierId = "supplier-ext-1",
                        SupplierNameSnapshot = "Supplier snapshot",
                        WarehouseId = "warehouse-ext-1",
                        WarehouseNameSnapshot = "Warehouse snapshot",
                        CreatedByUserId = purchasingUser.Id,
                        CreatedAtUtc = DateTimeOffset.UtcNow,
                        UpdatedAtUtc = DateTimeOffset.UtcNow,
                    }
                );
                database.WarehouseGoodsReceipts.Add(
                    new WarehouseGoodsReceipt
                    {
                        Id = receiptId,
                        ReceiptCode = "RCV-TEST-01",
                        PurchaseOrderId = orderId,
                        LinkedReference = "POD-RECEIPT-01",
                        SupplierName = "Warehouse recorded supplier",
                        ReceivedBy = "warehouse-staff",
                        Status = "Received",
                        ReceivedAtUtc = DateTimeOffset.UtcNow,
                        Lines =
                        [
                            new WarehouseGoodsReceiptLine
                            {
                                Id = Guid.NewGuid(),
                                Sku = "SKU-1",
                                ProductName = "Rice",
                                OrderedQty = 10,
                                ReceivedQty = 9,
                            },
                        ],
                    }
                );
                await database.SaveChangesAsync();
            }
        );

        using (var scope = factory.Services.CreateScope())
        {
            var service = scope.ServiceProvider.GetRequiredService<PurchasingWarehouseReceiptService>();
            Assert.Single(await service.GetOwnedReceiptsAsync(purchasingUser.Id, CancellationToken.None));
        }

        var response = await buyer.GetAsync("/api/purchasing/purchase-orders/receipts");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var records = await response.Content.ReadFromJsonAsync<PurchasingWarehouseReceiptResponse[]>();
        var record = Assert.Single(records!);
        Assert.Equal(receiptId, record.Id);
        Assert.Equal(orderId, record.PurchaseOrderId);
        Assert.Equal("POD-RECEIPT-01", record.PurchaseOrderReference);
        var line = Assert.Single(record.Lines);
        Assert.Equal(10, line.OrderedQuantity);
        Assert.Equal(9, line.ReceivedQuantity);

        using var anotherBuyer = factory.NewClient();
        var otherPurchasingUser = await factory.CreateUserAsync("PurchasingManager");
        await AuthenticateAsync(factory, anotherBuyer, otherPurchasingUser);
        Assert.Empty(
            await anotherBuyer.GetFromJsonAsync<PurchasingWarehouseReceiptResponse[]>(
                "/api/purchasing/purchase-orders/receipts"
            ) ?? []
        );

        using var warehouseClient = factory.NewClient();
        var warehouseUser = await factory.CreateUserAsync("WarehouseStaff");
        await AuthenticateAsync(factory, warehouseClient, warehouseUser);
        Assert.Equal(
            HttpStatusCode.Forbidden,
            (await warehouseClient.GetAsync("/api/purchasing/purchase-orders/receipts")).StatusCode
        );

        using var anonymous = factory.NewClient();
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await anonymous.GetAsync("/api/purchasing/purchase-orders/receipts")).StatusCode
        );
    }

    [Fact]
    public async Task PurchasingReadsWarehouseStatusAndGroupedDemandWithoutReviewPrivileges()
    {
        using var factory = new AuthenticationFactory();
        using var buyer = factory.NewClient();
        using var supplier = factory.NewClient();
        using var anonymous = factory.NewClient();
        var user = await factory.CreateUserAsync("PurchasingManager");
        await AuthenticateAsync(factory, buyer, user);
        await AuthenticateAsync(factory, supplier, await factory.CreateUserAsync("Supplier"));
        const string root = "/api/purchasing/purchase-orders/";
        foreach (var path in new[] { "stock-positions", "branch-requests" })
        {
            Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.GetAsync(root + path)).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await supplier.GetAsync(root + path)).StatusCode);
            Assert.Equal(HttpStatusCode.MethodNotAllowed, (await buyer.PostAsync(root + path, null)).StatusCode);
        }

        var site = new Location
        {
            Id = Guid.NewGuid(),
            Name = "Central",
            Code = "WH-01",
            Type = "Warehouse",
            Status = "Active",
        };
        var branch = new Location
        {
            Id = Guid.NewGuid(),
            Name = "Branch A",
            NormalizedName = "BRANCH A",
            NormalizedCode = "BR-01",
            Code = "BR-01",
            Type = "Branch",
            Status = "Active",
        };
        var zone = new WarehouseZone
        {
            Id = Guid.NewGuid(),
            WarehouseCode = site.Code,
            Code = "Z",
            NormalizedCode = "Z",
        };
        var product = new Product
        {
            Id = Guid.NewGuid(),
            Name = "Tea",
            Category = new Category { Id = Guid.NewGuid(), Name = "Food" },
            BaseUnit = new Unit { Id = Guid.NewGuid(), Name = "Pack" },
        };
        var group = Guid.NewGuid();
        await factory.MutateAsync(
            async (db, _) =>
            {
                db.AddRange(site, branch, zone, product);
                foreach (var code in new[] { "TEA1", "TEA2" })
                {
                    var item =
                        code == "TEA1"
                            ? product
                            : new Product
                            {
                                Id = Guid.NewGuid(),
                                Name = "Black tea",
                                Category = product.Category,
                                BaseUnit = product.BaseUnit,
                            };
                    if (item != product)
                        db.Products.Add(item);
                    var sku = new ProductSku
                    {
                        Id = Guid.NewGuid(),
                        ProductId = item.Id,
                        Sku = code,
                        NormalizedSku = code,
                    };
                    db.AddRange(
                        sku,
                        new WarehouseStockItem
                        {
                            Id = Guid.NewGuid(),
                            WarehouseCode = site.Code,
                            ZoneId = zone.Id,
                            Sku = code,
                            NormalizedSku = code,
                            Name = item.Name,
                            StockQty = 2,
                            ReorderLevel = 2,
                            IsQuarantined = code == "TEA2",
                            MasterProductSkuId = sku.Id,
                        },
                        new BranchEntry
                        {
                            Id = Guid.NewGuid(),
                            Kind = "Warehouse request",
                            RequestGroupId = group,
                            LocationId = branch.Id,
                            DestinationId = site.Id,
                            Status = "Pending",
                            ActorId = user.Id,
                            ProductSkuId = sku.Id,
                            Quantity = 5,
                            CreatedUtc = DateTime.UtcNow,
                        }
                    );
                }
                db.WarehouseStockItems.Add(
                    new WarehouseStockItem
                    {
                        Id = Guid.NewGuid(),
                        WarehouseCode = site.Code,
                        ZoneId = zone.Id,
                        Sku = "OTHER",
                        NormalizedSku = "OTHER",
                        Name = "Unmapped",
                    }
                );
                await db.SaveChangesAsync();
            }
        );
        var stock = await buyer.GetFromJsonAsync<StockPosition[]>(root + "stock-positions");
        Assert.Equal("Quarantined", stock!.Single(x => x.Sku == "TEA2").Status);
        Assert.Equal("Low Stock", stock!.Single(x => x.Sku == "TEA1").Status);
        Assert.Null(stock!.Single(x => x.Sku == "OTHER").ProductId);
        var request = Assert.Single((await buyer.GetFromJsonAsync<BranchDemand[]>(root + "branch-requests"))!);
        Assert.Equal(group, request.Id);
        Assert.Equal(2, request.Lines.Count);
        Assert.Equal("Pending", request.Status);
    }

    [Fact]
    public async Task PurchasingManagerCanViewAndReviewWarehouseReplenishmentRequests()
    {
        using var factory = new AuthenticationFactory();
        using var warehouseClient = factory.NewClient();
        using var buyer = factory.NewClient();
        using var anonymous = factory.NewClient();

        var warehouseManager = await factory.CreateUserAsync("WarehouseManager");
        var purchasingManager = await factory.CreateUserAsync("PurchasingManager");
        await AuthenticateAsync(factory, warehouseClient, warehouseManager);
        await AuthenticateAsync(factory, buyer, purchasingManager);

        const string root = "/api/purchasing/purchase-orders/";
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.GetAsync(root + "replenishment-requests")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await warehouseClient.GetAsync(root + "replenishment-requests")).StatusCode);

        var createdResp = await warehouseClient.PostAsJsonAsync("/api/warehouse/replenishment-requests", new
        {
            Items = "Keeri Samba Rice 5kg",
            Quantities = "50 kg",
            Notes = "Urgent restock for Zone C",
        });
        createdResp.EnsureSuccessStatusCode();

        var demands = await buyer.GetFromJsonAsync<WarehouseReplenishmentDemand[]>(root + "replenishment-requests");
        var demand = Assert.Single(demands!);
        Assert.Equal("Keeri Samba Rice 5kg", demand.ItemsSummary);
        Assert.Equal("50 kg", demand.QuantitiesSummary);
        Assert.Equal("Pending", demand.Status);

        var statusResp = await buyer.PostAsJsonAsync(root + $"replenishment-requests/{demand.Id}/status", new
        {
            Status = "Approved",
        });
        statusResp.EnsureSuccessStatusCode();
        var updated = await statusResp.Content.ReadFromJsonAsync<WarehouseReplenishmentDemand>();
        Assert.Equal("Approved", updated!.Status);
        Assert.False(string.IsNullOrWhiteSpace(updated.PurchasingOfficer));

        var badResp = await buyer.PostAsJsonAsync(root + $"replenishment-requests/{demand.Id}/status", new
        {
            Status = "Invalid",
        });
        Assert.Equal(HttpStatusCode.BadRequest, badResp.StatusCode);

        var regCreate = await warehouseClient.PostAsJsonAsync("/api/warehouse/regular-purchases", new
        {
            ItemSku = "SKU-R25",
            ItemName = "Keeri Samba Rice 5kg",
            Quantity = 150,
            Unit = "kg",
            FrequencyDays = 7,
            LastDeliveryStatus = "Arrived",
            LastDeliveryDate = "2026-12-18",
            Notes = "Weekly rice schedule",
        });
        regCreate.EnsureSuccessStatusCode();

        var schedules = await buyer.GetFromJsonAsync<WarehouseRegularPurchaseDemand[]>(root + "regular-purchases");
        var schedule = Assert.Single(schedules!);
        Assert.Equal("SKU-R25", schedule.ItemSku);
        Assert.Equal(150, schedule.Quantity);
        Assert.Equal(7, schedule.FrequencyDays);
        Assert.Equal("Arrived", schedule.LastDeliveryStatus);

        var regApprove = await buyer.PostAsJsonAsync(root + $"regular-purchases/{schedule.Id}/status", new
        {
            Status = "Approved",
        });
        regApprove.EnsureSuccessStatusCode();
        Assert.Equal("Approved", (await regApprove.Content.ReadFromJsonAsync<WarehouseRegularPurchaseDemand>())!.PurchasingStatus);

        var regEdit = await warehouseClient.PutAsJsonAsync($"/api/warehouse/regular-purchases/{schedule.ScheduleCode}", new
        {
            ItemSku = "SKU-R25",
            ItemName = "Keeri Samba Rice 5kg",
            Quantity = 200,
            Unit = "kg",
            FrequencyDays = 10,
            LastDeliveryStatus = "Not Arrived",
            LastDeliveryDate = "2026-12-23",
            Notes = "Missed cycle",
        });
        regEdit.EnsureSuccessStatusCode();

        var afterEdit = Assert.Single((await buyer.GetFromJsonAsync<WarehouseRegularPurchaseDemand[]>(root + "regular-purchases"))!);
        Assert.Equal(200, afterEdit.Quantity);
        Assert.Equal(10, afterEdit.FrequencyDays);
        Assert.Equal("Not Arrived", afterEdit.LastDeliveryStatus);

        (await warehouseClient.DeleteAsync($"/api/warehouse/regular-purchases/{schedule.ScheduleCode}")).EnsureSuccessStatusCode();
        Assert.Empty((await buyer.GetFromJsonAsync<WarehouseRegularPurchaseDemand[]>(root + "regular-purchases"))!);
    }

    private static async Task AuthenticateAsync(
        AuthenticationFactory factory,
        HttpClient client,
        Aurevix.Api.Auth.ApplicationUser user
    )
    {
        var login = await factory.LoginAsync(client, user);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", login.AccessToken);
    }
}
