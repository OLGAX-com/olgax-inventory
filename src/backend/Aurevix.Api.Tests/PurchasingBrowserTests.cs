using System.Diagnostics;
using Aurevix.Api.Modules.Admin.MasterData;
using Aurevix.Api.Modules.Branch;
using Aurevix.Api.Modules.Supplier;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Hosting.Server.Features;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Aurevix.Api.Tests;

// Opt in after building both SPA modes. The browser uses the real controllers
// with the test suite's isolated Identity store and generated account credentials.
public sealed class PurchasingBrowserTests
{
    private sealed class BrowserFactAttribute : FactAttribute
    {
        public BrowserFactAttribute()
        {
            if (Environment.GetEnvironmentVariable("AUREVIX_PURCHASING_BROWSER") != "1")
                Skip = "Set AUREVIX_PURCHASING_BROWSER=1 after building the browser fixtures.";
        }
    }

    [BrowserFact]
    public async Task PurchasingBrowserFlows()
    {
        using var factory = new AuthenticationFactory(concurrentBrowserRequests: true);
        factory.UseKestrel(0);
        var buyer = await factory.CreateUserAsync("PurchasingManager");
        var supplier = await factory.CreateUserAsync("Supplier");
        var branchUser = await factory.CreateUserAsync("BranchManager");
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
        var sku = new ProductSku
        {
            Id = Guid.NewGuid(),
            ProductId = product.Id,
            Sku = "TEA",
            NormalizedSku = "TEA",
        };
        await factory.MutateAsync(
            async (db, _) =>
            {
                db.AddRange(
                    site,
                    branch,
                    zone,
                    product,
                    sku,
                    new WarehouseStockItem
                    {
                        Id = Guid.NewGuid(),
                        WarehouseCode = site.Code,
                        ZoneId = zone.Id,
                        Sku = sku.Sku,
                        NormalizedSku = sku.Sku,
                        Name = product.Name,
                        StockQty = 2,
                        ReorderLevel = 5,
                        MasterProductSkuId = sku.Id,
                    },
                    new SupplierOffer
                    {
                        SupplierId = supplier.Id,
                        ProductSkuId = sku.Id,
                        UnitPrice = 10m,
                        AvailableQuantity = 12m,
                        CurrencyCode = "LKR",
                        Status = "Active",
                        CreatedAtUtc = DateTimeOffset.UtcNow,
                        UpdatedAtUtc = DateTimeOffset.UtcNow,
                    },
                    new BranchEntry
                    {
                        Id = Guid.NewGuid(),
                        Kind = "Warehouse request",
                        RequestGroupId = Guid.NewGuid(),
                        LocationId = branch.Id,
                        DestinationId = site.Id,
                        Status = "Pending",
                        ActorId = branchUser.Id,
                        ProductSkuId = sku.Id,
                        Quantity = 5,
                        CreatedUtc = DateTime.UtcNow,
                    }
                );
                await db.SaveChangesAsync();
            }
        );
        var url = factory
            .Services.GetRequiredService<IServer>()
            .Features.Get<IServerAddressesFeature>()!
            .Addresses.Single();
        var start = new ProcessStartInfo("node", "tests/purchasing-flows.browser.mjs")
        {
            WorkingDirectory = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "../../../../../frontend")),
            UseShellExecute = false,
            RedirectStandardError = true,
            RedirectStandardOutput = true,
        };
        start.Environment["TEST_API"] = url;
        start.Environment["TEST_BUYER"] = buyer.UserName;
        start.Environment["TEST_SUPPLIER"] = supplier.UserName;
        start.Environment["TEST_SUPPLIER_ID"] = supplier.Id;
        start.Environment["TEST_SKU_ID"] = sku.Id.ToString();
        start.Environment["TEST_PASSWORD"] = factory.Password;
        using var process = Process.Start(start)!;
        var errors = process.StandardError.ReadToEndAsync();
        var output = process.StandardOutput.ReadToEndAsync();
        await process.WaitForExitAsync();
        var result = await output + await errors;
        Assert.True(process.ExitCode == 0, result.Replace(factory.Password, "[redacted]"));
    }
}
