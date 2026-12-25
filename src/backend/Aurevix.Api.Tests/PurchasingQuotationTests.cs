using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Aurevix.Api.Modules.Purchasing.Quotations.Contracts;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class PurchasingQuotationTests
{
    [Fact]
    public async Task PurchasingManagerCanCaptureCompareAndEditOwnedExternalQuotationSnapshots()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var user = await factory.CreateUserAsync("PurchasingManager");
        await AuthenticateAsync(factory, client, user);

        var createdResponse = await client.PostAsJsonAsync("/api/purchasing/quotations", Request());
        Assert.Equal(HttpStatusCode.Created, createdResponse.StatusCode);
        var created = (await createdResponse.Content.ReadFromJsonAsync<PurchasingQuotationResponse>())!;
        Assert.StartsWith("PQC-", created.Reference);
        Assert.Equal("SUP-EXT-104", created.SupplierExternalId);
        Assert.Equal("LKR", created.CurrencyCode);
        Assert.Equal(123.4567m, Assert.Single(created.Lines).UnitPrice);
        Assert.Equal(11.250m, created.Lines[0].AvailableQuantity);
        Assert.Equal(1, created.Revision);

        var firstHistory = await client.GetFromJsonAsync<PurchasingQuotationHistoryResponse[]>(
            $"/api/purchasing/quotations/{created.Id}/history"
        );
        Assert.NotNull(firstHistory);
        var first = Assert.Single(firstHistory);
        Assert.Equal(user.UserName, first.ChangedByUsername);
        Assert.Equal("SKU-RICE-01", Assert.Single(first.Lines).ProductCodeSnapshot);
        Assert.Equal(123.4567m, first.Lines[0].UnitPrice);
        Assert.Equal(DateTimeKind.Utc, first.ChangedAtUtc.UtcDateTime.Kind);

        var updateResponse = await client.PutAsJsonAsync(
            $"/api/purchasing/quotations/{created.Id}?revision={created.Revision}",
            Request(unitPrice: 124.1250m, available: 8m)
        );
        Assert.Equal(HttpStatusCode.OK, updateResponse.StatusCode);
        var updated = (await updateResponse.Content.ReadFromJsonAsync<PurchasingQuotationResponse>())!;
        Assert.Equal(2, updated.Revision);
        Assert.Equal(124.1250m, Assert.Single(updated.Lines).UnitPrice);

        var history = await client.GetFromJsonAsync<PurchasingQuotationHistoryResponse[]>(
            $"/api/purchasing/quotations/{created.Id}/history"
        );
        Assert.NotNull(history);
        Assert.Equal(2, history.Length);
        Assert.Equal(123.4567m, Assert.Single(history[0].Lines).UnitPrice);
        Assert.Equal(124.1250m, Assert.Single(history[1].Lines).UnitPrice);

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            factory.MutateAsync(
                async (database, _) =>
                {
                    var item = await database.PurchasingQuotationHistory.SingleAsync(row =>
                        row.PurchasingQuotationId == created.Id && row.Revision == 1
                    );
                    item.Notes = "rewrite historical capture";
                    await database.SaveChangesAsync();
                }
            )
        );
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            factory.MutateAsync(
                async (database, _) =>
                {
                    var line = await database.PurchasingQuotationHistoryLines.SingleAsync(row =>
                        row.History!.PurchasingQuotationId == created.Id && row.History.Revision == 1
                    );
                    database.PurchasingQuotationHistoryLines.Remove(line);
                    await database.SaveChangesAsync();
                }
            )
        );

        var listed = await client.GetFromJsonAsync<PurchasingQuotationResponse[]>(
            "/api/purchasing/quotations?currency=lkr&search=rice"
        );
        Assert.NotNull(listed);
        Assert.Single(listed);
        Assert.Equal(created.Id, listed[0].Id);

        using var otherBuyer = factory.NewClient();
        var otherUser = await factory.CreateUserAsync("PurchasingManager");
        await AuthenticateAsync(factory, otherBuyer, otherUser);
        Assert.Equal(
            HttpStatusCode.NotFound,
            (await otherBuyer.GetAsync($"/api/purchasing/quotations/{created.Id}")).StatusCode
        );
        Assert.Equal(
            HttpStatusCode.NotFound,
            (await otherBuyer.GetAsync($"/api/purchasing/quotations/{created.Id}/history")).StatusCode
        );
    }

    [Fact]
    public async Task QuotationValidationRejectsBadDatesAmountsAndDuplicateProductUnits()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var user = await factory.CreateUserAsync("PurchasingManager");
        await AuthenticateAsync(factory, client, user);

        var badDates = withDates(Request(), new DateOnly(2027, 2, 1), new DateOnly(2027, 1, 1));
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (await client.PostAsJsonAsync("/api/purchasing/quotations", badDates)).StatusCode
        );

        Assert.Equal(
            HttpStatusCode.BadRequest,
            (await client.PostAsJsonAsync("/api/purchasing/quotations", Request(unitPrice: -0.01m))).StatusCode
        );

        var duplicateLines = withLineCount(2);
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (await client.PostAsJsonAsync("/api/purchasing/quotations", duplicateLines)).StatusCode
        );

        var created = (
            await (
                await client.PostAsJsonAsync("/api/purchasing/quotations", Request())
            ).Content.ReadFromJsonAsync<PurchasingQuotationResponse>()
        )!;
        var stale = await client.PutAsJsonAsync(
            $"/api/purchasing/quotations/{created.Id}?revision=4",
            Request(unitPrice: 125m)
        );
        Assert.Equal(HttpStatusCode.Conflict, stale.StatusCode);
        var afterStaleUpdate = await client.GetFromJsonAsync<PurchasingQuotationHistoryResponse[]>(
            $"/api/purchasing/quotations/{created.Id}/history"
        );
        Assert.NotNull(afterStaleUpdate);
        Assert.Single(afterStaleUpdate);
    }

    [Fact]
    public async Task QuotationEndpointsRequirePurchasingManager()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var user = await factory.CreateUserAsync("WarehouseManager");
        await AuthenticateAsync(factory, client, user);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/purchasing/quotations")).StatusCode);
        Assert.Equal(
            HttpStatusCode.Forbidden,
            (await client.PostAsJsonAsync("/api/purchasing/quotations", Request())).StatusCode
        );
    }

    [Fact]
    public async Task PurchasingManagerCanPersistAndReadMultipleQuotationLines()
    {
        using var factory = new AuthenticationFactory();
        using var client = factory.NewClient();
        var user = await factory.CreateUserAsync("PurchasingManager");
        await AuthenticateAsync(factory, client, user);

        var source = Request();
        var secondLine = new PurchasingQuotationLineRequest
        {
            ProductExternalId = "PROD-EXT-TEA",
            ProductCodeSnapshot = "SKU-TEA-02",
            ProductNameSnapshot = "Tea as described on quote",
            UnitSnapshot = "pack",
            QuotedQuantity = 12m,
            UnitPrice = 456.7890m,
            AvailableQuantity = 9m,
        };
        var request = new PurchasingQuotationRequest
        {
            SupplierExternalId = source.SupplierExternalId,
            SupplierNameSnapshot = source.SupplierNameSnapshot,
            ExternalQuotationReference = source.ExternalQuotationReference,
            QuotationDate = source.QuotationDate,
            ValidFrom = source.ValidFrom,
            ValidUntil = source.ValidUntil,
            CurrencyCode = source.CurrencyCode,
            Notes = source.Notes,
            Lines = [.. source.Lines, secondLine],
        };

        var response = await client.PostAsJsonAsync("/api/purchasing/quotations", request);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var created = (await response.Content.ReadFromJsonAsync<PurchasingQuotationResponse>())!;
        Assert.Equal(2, created.Lines.Count);
        Assert.Equal(["SKU-RICE-01", "SKU-TEA-02"], created.Lines.Select(line => line.ProductCodeSnapshot));

        var reloaded = await client.GetFromJsonAsync<PurchasingQuotationResponse>(
            $"/api/purchasing/quotations/{created.Id}"
        );
        Assert.NotNull(reloaded);
        Assert.Equal(2, reloaded.Lines.Count);
        Assert.Equal(456.7890m, reloaded.Lines[1].UnitPrice);

        var history = await client.GetFromJsonAsync<PurchasingQuotationHistoryResponse[]>(
            $"/api/purchasing/quotations/{created.Id}/history"
        );
        Assert.NotNull(history);
        Assert.Equal(2, Assert.Single(history).Lines.Count);
    }

    private static PurchasingQuotationRequest Request(decimal unitPrice = 123.4567m, decimal? available = 11.250m) =>
        new()
        {
            SupplierExternalId = "SUP-EXT-104",
            SupplierNameSnapshot = "Supplier name as printed on quote",
            ExternalQuotationReference = "Q-2026-88",
            QuotationDate = new DateOnly(2026, 12, 3),
            ValidFrom = new DateOnly(2026, 12, 3),
            ValidUntil = new DateOnly(2026, 12, 20),
            CurrencyCode = "lkr",
            Notes = "Captured from an externally received document.",
            Lines =
            [
                new PurchasingQuotationLineRequest
                {
                    ProductExternalId = "PROD-EXT-RICE",
                    ProductCodeSnapshot = "SKU-RICE-01",
                    ProductNameSnapshot = "Rice as described on quote",
                    UnitSnapshot = "bag",
                    QuotedQuantity = 25m,
                    UnitPrice = unitPrice,
                    AvailableQuantity = available,
                },
            ],
        };

    private static PurchasingQuotationRequest withDates(
        PurchasingQuotationRequest source,
        DateOnly validFrom,
        DateOnly validUntil
    ) =>
        new()
        {
            SupplierExternalId = source.SupplierExternalId,
            SupplierNameSnapshot = source.SupplierNameSnapshot,
            ExternalQuotationReference = source.ExternalQuotationReference,
            QuotationDate = source.QuotationDate,
            ValidFrom = validFrom,
            ValidUntil = validUntil,
            CurrencyCode = source.CurrencyCode,
            Notes = source.Notes,
            Lines = source.Lines,
        };

    private static PurchasingQuotationRequest withLineCount(int count)
    {
        var source = Request();
        return new PurchasingQuotationRequest
        {
            SupplierExternalId = source.SupplierExternalId,
            SupplierNameSnapshot = source.SupplierNameSnapshot,
            ExternalQuotationReference = source.ExternalQuotationReference,
            QuotationDate = source.QuotationDate,
            ValidFrom = source.ValidFrom,
            ValidUntil = source.ValidUntil,
            CurrencyCode = source.CurrencyCode,
            Notes = source.Notes,
            Lines = [.. source.Lines, .. source.Lines.Take(count - 1)],
        };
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
