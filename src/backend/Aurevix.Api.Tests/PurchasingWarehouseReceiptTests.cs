using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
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
        await factory.MutateAsync(async (database, _) =>
        {
            database.PurchaseOrders.Add(new PurchaseOrder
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
            });
            database.WarehouseGoodsReceipts.Add(new WarehouseGoodsReceipt
            {
                Id = receiptId,
                ReceiptCode = "RCV-TEST-01",
                PurchaseOrderId = orderId,
                LinkedReference = "POD-RECEIPT-01",
                SupplierName = "Warehouse recorded supplier",
                ReceivedBy = "warehouse-staff",
                Status = "Received",
                ReceivedAtUtc = DateTimeOffset.UtcNow,
                Lines = [new WarehouseGoodsReceiptLine
                {
                    Id = Guid.NewGuid(), Sku = "SKU-1", ProductName = "Rice", OrderedQty = 10, ReceivedQty = 9,
                }],
            });
            await database.SaveChangesAsync();
        });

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
        Assert.Empty(await anotherBuyer.GetFromJsonAsync<PurchasingWarehouseReceiptResponse[]>(
            "/api/purchasing/purchase-orders/receipts") ?? []);

        using var warehouseClient = factory.NewClient();
        var warehouseUser = await factory.CreateUserAsync("WarehouseStaff");
        await AuthenticateAsync(factory, warehouseClient, warehouseUser);
        Assert.Equal(HttpStatusCode.Forbidden,
            (await warehouseClient.GetAsync("/api/purchasing/purchase-orders/receipts")).StatusCode);

        using var anonymous = factory.NewClient();
        Assert.Equal(HttpStatusCode.Unauthorized,
            (await anonymous.GetAsync("/api/purchasing/purchase-orders/receipts")).StatusCode);
    }

    private static async Task AuthenticateAsync(AuthenticationFactory factory, HttpClient client,
        Aurevix.Api.Auth.ApplicationUser user)
    {
        var login = await factory.LoginAsync(client, user);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", login.AccessToken);
    }
}
