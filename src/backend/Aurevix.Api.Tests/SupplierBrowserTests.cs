using System.Diagnostics;
using System.Text.RegularExpressions;
using Aurevix.Api.Auth;
using Aurevix.Api.Modules.Admin.Access;
using Aurevix.Api.Modules.Admin.MasterData;
using Aurevix.Api.Modules.Purchasing.Preferences;
using Aurevix.Api.Modules.Warehouse.Domain;
using Aurevix.Api.Shared.Email;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Hosting.Server.Features;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class SupplierBrowserTests
{
    private sealed class SupplierBrowserFactAttribute : FactAttribute
    {
        public SupplierBrowserFactAttribute()
        {
            if (Environment.GetEnvironmentVariable("AUREVIX_SUPPLIER_BROWSER") != "1")
                Skip =
                    "Set AUREVIX_SUPPLIER_BROWSER=1 after building the Real Mode frontend and verifying the local browser executable.";
        }
    }

    private sealed class SupplierPostgresBrowserFactAttribute : FactAttribute
    {
        public SupplierPostgresBrowserFactAttribute()
        {
            if (Environment.GetEnvironmentVariable("AUREVIX_SUPPLIER_BROWSER_POSTGRES") != "1")
                Skip = "Set AUREVIX_SUPPLIER_BROWSER_POSTGRES=1 after verifying the local isolated PostgreSQL target.";
            else if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("AUREVIX_TEST_POSTGRES_CONNECTION")))
                Skip = "AUREVIX_TEST_POSTGRES_CONNECTION is unavailable; the PostgreSQL browser scenario was not run.";
        }
    }

    private sealed class BrowserMailbox(string codeFile) : IAurevixEmailSender
    {
        public Task SendAsync(string email, string name, string subject, string body, CancellationToken ct)
        {
            var code = Regex.Match(body, @"\b[0-9]{6}\b").Value;
            if (code.Length != 6)
                throw new InvalidOperationException("The test mail did not contain a verification code.");
            File.WriteAllText(codeFile, code);
            return Task.CompletedTask;
        }
    }

    [SupplierBrowserFact]
    public async Task SupplierRealModePagesAndWorkflowsUseTheIsolatedApi() =>
        await RunSupplierBrowserAcceptanceAsync(postgres: false);

    [SupplierPostgresBrowserFact]
    public async Task SupplierRealModePagesAndWorkflowsUseTheVerifiedIsolatedPostgresApi() =>
        await RunSupplierBrowserAcceptanceAsync(postgres: true);

    private async Task RunSupplierBrowserAcceptanceAsync(bool postgres)
    {
        if (postgres)
            VerifyIsolatedPostgresTarget();
        var mailboxFile = Path.Combine(
            Path.GetTempPath(),
            "Aurevix-Supplier-Mailbox-" + Guid.NewGuid().ToString("N") + ".txt"
        );
        using var factory = new AuthenticationFactory(postgres: postgres, concurrentBrowserRequests: !postgres)
        {
            Mailbox = new BrowserMailbox(mailboxFile),
        };
        factory.UseKestrel(0);
        var supplier = await factory.CreateUserAsync("Supplier");
        var otherSupplier = await factory.CreateUserAsync("Supplier");
        var buyer = await factory.CreateUserAsync("PurchasingManager");
        var warehouseManager = await factory.CreateUserAsync("WarehouseManager");
        var supplierEmail = supplier.UserName + "@example.test";
        var site = new Location
        {
            Id = Guid.NewGuid(),
            Name = "Browser Warehouse",
            Code = "WH-BROWSER",
            Type = "Warehouse",
            Status = "Active",
        };
        var zone = new WarehouseZone
        {
            Id = Guid.NewGuid(),
            WarehouseCode = site.Code,
            Code = "A",
            NormalizedCode = "A",
        };
        var product = new Product
        {
            Id = Guid.NewGuid(),
            Name = "Browser Milk",
            Category = new Category { Id = Guid.NewGuid(), Name = "Browser Food" },
            BaseUnit = new Unit { Id = Guid.NewGuid(), Name = "Bottle" },
        };
        var sku = new ProductSku
        {
            Id = Guid.NewGuid(),
            ProductId = product.Id,
            Sku = "BROWSER-MILK",
            NormalizedSku = "BROWSER-MILK",
        };
        await factory.MutateAsync(
            async (db, _) =>
            {
                db.AddRange(
                    site,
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
                    new UserLocationAssignment
                    {
                        UserId = warehouseManager.Id,
                        LocationId = site.Id,
                        AssignedAtUtc = DateTimeOffset.UtcNow,
                    }
                );
                var supplierUser = await db.Users.SingleAsync(user => user.Id == supplier.Id);
                supplierUser.FullName = "Supplier Browser Account";
                supplierUser.Email = supplierEmail;
                supplierUser.NormalizedEmail = supplierUser.Email.ToUpperInvariant();
                supplierUser.EmailConfirmed = false;
                var otherUser = await db.Users.SingleAsync(user => user.Id == otherSupplier.Id);
                otherUser.FullName = "Other Supplier Browser Account";
                var buyerUser = await db.Users.SingleAsync(user => user.Id == buyer.Id);
                buyerUser.FullName = "Purchasing Browser Manager";
                buyerUser.Email = buyer.UserName + "@example.test";
                buyerUser.NormalizedEmail = buyerUser.Email.ToUpperInvariant();
                buyerUser.EmailConfirmed = true;
                db.PurchasingUserPreferences.Add(
                    new PurchasingUserPreference
                    {
                        Id = Guid.NewGuid(),
                        UserId = buyer.Id,
                        NotifyOnSupplierResponses = true,
                        NotifyOnDeliveryUpdates = true,
                        NotifyOnInvoiceUpdates = true,
                        Revision = 1,
                    }
                );
                await db.SaveChangesAsync();
            }
        );

        var frontend = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "../../../../../frontend"));
        var browser = Environment.GetEnvironmentVariable("AUREVIX_BROWSER_PATH");
        if (string.IsNullOrWhiteSpace(browser))
            browser = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "ms-playwright",
                "chromium-1255",
                "chrome-win64",
                "chrome.exe"
            );
        Assert.True(File.Exists(browser), "The configured local Playwright Chromium executable was not found.");
        Assert.True(
            File.Exists(Path.Combine(frontend, "dist", "index.html")),
            "Build the Real Mode frontend before the Supplier browser test."
        );

        var screenshotDirectory = Path.Combine(
            Path.GetTempPath(),
            "Aurevix-Supplier-Browser-" + Guid.NewGuid().ToString("N")
        );
        Directory.CreateDirectory(screenshotDirectory);
        var api = factory
            .Services.GetRequiredService<IServer>()
            .Features.Get<IServerAddressesFeature>()!
            .Addresses.Single();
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
        start.Environment["TEST_EMAIL"] = supplierEmail;
        start.Environment["TEST_OTHER_SUPPLIER"] = otherSupplier.UserName!;
        start.Environment["TEST_BUYER"] = buyer.UserName!;
        start.Environment["TEST_BUYER_ID"] = buyer.Id;
        start.Environment["TEST_WAREHOUSE_MANAGER"] = warehouseManager.UserName!;
        start.Environment["TEST_SKU_ID"] = sku.Id.ToString();
        start.Environment["TEST_PASSWORD"] = factory.Password;
        start.Environment["AUREVIX_BROWSER_PATH"] = browser;
        start.Environment["TEST_SCREENSHOTS"] = screenshotDirectory;
        start.Environment["TEST_MAILBOX_FILE"] = mailboxFile;

        using var process = Process.Start(start)!;
        var stdout = process.StandardOutput.ReadToEndAsync();
        var stderr = process.StandardError.ReadToEndAsync();
        using var timeout = new CancellationTokenSource(TimeSpan.FromMinutes(8));
        try
        {
            await process.WaitForExitAsync(timeout.Token);
        }
        finally
        {
            if (!process.HasExited)
                process.Kill(entireProcessTree: true);
            if (File.Exists(mailboxFile))
                File.Delete(mailboxFile);
        }
        var output = (await stdout + await stderr).Replace(factory.Password, "[redacted]", StringComparison.Ordinal);
        Assert.True(process.ExitCode == 0, output);
        Assert.Contains("Supplier Real Mode browser acceptance passed", output);
        Assert.Equal(9, Directory.GetFiles(screenshotDirectory, "*.png").Length);
        await factory.MutateAsync(
            async (db, _) =>
            {
                var outbox = await db.EmailOutboxMessages.AsNoTracking().ToListAsync();
                Assert.Contains(outbox, item =>
                    item.EventType == PurchasingEmailEventType.SupplierResponseUpdated
                    && item.RecipientUserId == buyer.Id
                );
                Assert.Contains(outbox, item =>
                    item.EventType == PurchasingEmailEventType.SupplierShipmentUpdated
                    && item.RecipientUserId == buyer.Id
                );
                Assert.Contains(outbox, item =>
                    item.EventType == PurchasingEmailEventType.GoodsReceiptRecorded && item.RecipientUserId == buyer.Id
                );
                Assert.Contains(outbox, item =>
                    item.EventType == PurchasingEmailEventType.SupplierInvoiceIssued && item.RecipientUserId == buyer.Id
                );
            }
        );
    }

    private static void VerifyIsolatedPostgresTarget()
    {
        var connectionString = Environment.GetEnvironmentVariable("AUREVIX_TEST_POSTGRES_CONNECTION")
            ?? throw new InvalidOperationException(
                "The opt-in PostgreSQL browser test requires an explicit local test connection."
            );
        var builder = new NpgsqlConnectionStringBuilder(connectionString);
        if (!string.Equals(builder.Host, "127.0.0.1", StringComparison.OrdinalIgnoreCase) || builder.Port != 55432)
            throw new InvalidOperationException(
                "Refusing PostgreSQL browser acceptance: only literal host 127.0.0.1 port 55432 is allowed."
            );

        using var connection = new NpgsqlConnection(connectionString);
        connection.Open();
        using var command = new NpgsqlCommand("SELECT current_setting('data_directory')", connection);
        var actual = Path.GetFullPath((string)command.ExecuteScalar()!);
        var expected = Path.GetFullPath(
            Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "Temp",
                "aurevix-pg-utf8-4701b7ad3cc54829a9cda3c8167fc6a1"
            )
        );
        if (!string.Equals(actual, expected, StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException(
                "Refusing PostgreSQL browser acceptance: the server data directory is not the expected isolated directory."
            );
    }
}
