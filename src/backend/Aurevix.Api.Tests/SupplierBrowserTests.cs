using System.Diagnostics;
using Aurevix.Api.Auth;
using Aurevix.Api.Modules.Admin.Access;
using Aurevix.Api.Modules.Admin.MasterData;
using Aurevix.Api.Modules.Warehouse.Domain;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Hosting.Server.Features;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class SupplierBrowserTests
{
    private sealed class SupplierBrowserFactAttribute : FactAttribute
    {
        public SupplierBrowserFactAttribute()
        {
            if (Environment.GetEnvironmentVariable("AUREVIX_SUPPLIER_BROWSER") != "1")
                Skip = "Set AUREVIX_SUPPLIER_BROWSER=1 after building the Real Mode frontend and verifying the local browser executable.";
        }
    }

    [SupplierBrowserFact]
    public async Task SupplierRealModePagesAndWorkflowsUseTheIsolatedApi()
    {
        using var factory = new AuthenticationFactory(concurrentBrowserRequests: true);
        factory.UseKestrel(0);
        var supplier = await factory.CreateUserAsync("Supplier");
        var otherSupplier = await factory.CreateUserAsync("Supplier");
        var buyer = await factory.CreateUserAsync("PurchasingManager");
        var warehouseManager = await factory.CreateUserAsync("WarehouseManager");
        var site = new Location { Id = Guid.NewGuid(), Name = "Browser Warehouse", Code = "WH-BROWSER", Type = "Warehouse", Status = "Active" };
        var zone = new WarehouseZone { Id = Guid.NewGuid(), WarehouseCode = site.Code, Code = "A", NormalizedCode = "A" };
        var product = new Product
        {
            Id = Guid.NewGuid(), Name = "Browser Milk",
            Category = new Category { Id = Guid.NewGuid(), Name = "Browser Food" },
            BaseUnit = new Unit { Id = Guid.NewGuid(), Name = "Bottle" },
        };
        var sku = new ProductSku { Id = Guid.NewGuid(), ProductId = product.Id, Sku = "BROWSER-MILK", NormalizedSku = "BROWSER-MILK" };
        await factory.MutateAsync(async (db, _) =>
        {
            db.AddRange(site, zone, product, sku,
                new WarehouseStockItem
                {
                    Id = Guid.NewGuid(), WarehouseCode = site.Code, ZoneId = zone.Id, Sku = sku.Sku,
                    NormalizedSku = sku.Sku, Name = product.Name, StockQty = 2, ReorderLevel = 5,
                    MasterProductSkuId = sku.Id,
                },
                new UserLocationAssignment
                {
                    UserId = warehouseManager.Id, LocationId = site.Id, AssignedAtUtc = DateTimeOffset.UtcNow,
                });
            var supplierUser = await db.Users.SingleAsync(user => user.Id == supplier.Id);
            supplierUser.FullName = "Supplier Browser Account";
            var otherUser = await db.Users.SingleAsync(user => user.Id == otherSupplier.Id);
            otherUser.FullName = "Other Supplier Browser Account";
            var buyerUser = await db.Users.SingleAsync(user => user.Id == buyer.Id);
            buyerUser.FullName = "Purchasing Browser Manager";
            await db.SaveChangesAsync();
        });

        var frontend = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "../../../../../frontend"));
        var browser = Environment.GetEnvironmentVariable("AUREVIX_BROWSER_PATH");
        if (string.IsNullOrWhiteSpace(browser))
            browser = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "ms-playwright", "chromium-1255", "chrome-win64", "chrome.exe");
        Assert.True(File.Exists(browser), "The configured local Playwright Chromium executable was not found.");
        Assert.True(File.Exists(Path.Combine(frontend, "dist", "index.html")), "Build the Real Mode frontend before the Supplier browser test.");

        var screenshotDirectory = Path.Combine(Path.GetTempPath(), "Aurevix-Supplier-Browser-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(screenshotDirectory);
        var api = factory.Services.GetRequiredService<IServer>().Features.Get<IServerAddressesFeature>()!.Addresses.Single();
        var start = new ProcessStartInfo("node")
        {
            WorkingDirectory = frontend,
            UseShellExecute = false,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            CreateNoWindow = true,
        };
        start.ArgumentList.Add("tests/supplier-real.browser.mjs");
        start.Environment["TEST_API"] = api;
        start.Environment["TEST_SUPPLIER"] = supplier.UserName!;
        start.Environment["TEST_SUPPLIER_ID"] = supplier.Id;
        start.Environment["TEST_OTHER_SUPPLIER"] = otherSupplier.UserName!;
        start.Environment["TEST_BUYER"] = buyer.UserName!;
        start.Environment["TEST_BUYER_ID"] = buyer.Id;
        start.Environment["TEST_WAREHOUSE_MANAGER"] = warehouseManager.UserName!;
        start.Environment["TEST_SKU_ID"] = sku.Id.ToString();
        start.Environment["TEST_PASSWORD"] = factory.Password;
        start.Environment["AUREVIX_BROWSER_PATH"] = browser;
        start.Environment["TEST_SCREENSHOTS"] = screenshotDirectory;

        using var process = Process.Start(start)!;
        var stdout = process.StandardOutput.ReadToEndAsync();
        var stderr = process.StandardError.ReadToEndAsync();
        using var timeout = new CancellationTokenSource(TimeSpan.FromMinutes(6));
        try
        {
            await process.WaitForExitAsync(timeout.Token);
        }
        finally
        {
            if (!process.HasExited) process.Kill(entireProcessTree: true);
        }
        var output = (await stdout + await stderr).Replace(factory.Password, "[redacted]", StringComparison.Ordinal);
        Assert.True(process.ExitCode == 0, output);
        Assert.Contains("Supplier Real Mode browser acceptance passed", output);
        Assert.Equal(9, Directory.GetFiles(screenshotDirectory, "*.png").Length);
    }
}
