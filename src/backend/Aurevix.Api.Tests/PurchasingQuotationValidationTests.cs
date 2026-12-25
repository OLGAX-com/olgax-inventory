using Aurevix.Api.Data;
using Aurevix.Api.Modules.Purchasing.Quotations;
using Aurevix.Api.Modules.Purchasing.Quotations.Contracts;
using Xunit;

namespace Aurevix.Api.Tests;

// Each test changes one value of a valid quotation, so a failure shows exactly which rule broke.
public sealed class PurchasingQuotationValidationTests
{
    [Fact]
    public async Task Valid_quotation_has_no_errors()
    {
        Assert.Empty(await ErrorsAsync(Quotation()));
    }

    [Theory]
    [InlineData(50, true)]
    [InlineData(51, false)]
    public async Task Quotation_accepts_at_most_fifty_product_lines(int lineCount, bool accepted)
    {
        var lines = Enumerable.Range(1, lineCount).Select(number => Line(productId: $"product-{number}")).ToArray();

        await AssertOnlyErrorAsync(Quotation(lines: lines), accepted ? null : "lines",
            "Add between 1 and 50 quoted product lines.");
    }

    [Theory]
    [InlineData(2000, true)]
    [InlineData(2001, false)]
    public async Task Notes_accept_at_most_two_thousand_characters(int length, bool accepted)
    {
        await AssertOnlyErrorAsync(Quotation(notes: new string('n', length)), accepted ? null : "notes",
            "Notes may not exceed 2,000 characters.");
    }

    [Theory]
    [InlineData("LKR", true)]
    [InlineData("usd", true)]
    [InlineData("LK", false)]
    [InlineData("LKRS", false)]
    [InlineData("L1R", false)]
    public async Task Currency_must_be_a_three_letter_code(string currency, bool accepted)
    {
        await AssertOnlyErrorAsync(Quotation(currency: currency), accepted ? null : "currencyCode",
            "Enter a three-letter currency code.");
    }

    [Theory]
    [InlineData("2026-12-10", "2026-12-10", true)]
    [InlineData("2026-12-10", "2026-12-09", false)]
    public async Task Validity_cannot_end_before_it_starts(string from, string until, bool accepted)
    {
        await AssertOnlyErrorAsync(Quotation(validFrom: DateOnly.Parse(from), validUntil: DateOnly.Parse(until)),
            accepted ? null : "validUntil", "The validity end date must be on or after its start date.");
    }

    [Theory]
    [InlineData("0", false)]
    [InlineData("0.001", true)]
    [InlineData("0.0001", false)]
    public async Task Quoted_quantity_must_be_positive_with_at_most_three_decimals(string quantity, bool accepted)
    {
        await AssertOnlyErrorAsync(Quotation(lines: [Line(quantity: decimal.Parse(quantity))]),
            accepted ? null : "lines[0].quotedQuantity",
            "Quoted quantity must be positive and use no more than three decimal places.");
    }

    [Theory]
    [InlineData("0", true)]
    [InlineData("-0.01", false)]
    [InlineData("1.0001", true)]
    [InlineData("1.00001", false)]
    public async Task Unit_price_cannot_be_negative_and_has_at_most_four_decimals(string price, bool accepted)
    {
        await AssertOnlyErrorAsync(Quotation(lines: [Line(price: decimal.Parse(price))]),
            accepted ? null : "lines[0].unitPrice",
            "Unit price must be non-negative and use no more than four decimal places.");
    }

    [Fact]
    public async Task Same_product_and_unit_twice_is_rejected_on_the_second_line()
    {
        await AssertOnlyErrorAsync(Quotation(lines: [Line(unit: "kg"), Line(unit: "KG")]),
            "lines[1].productExternalId", "A product and unit may appear only once in a quotation.");
    }

    [Fact]
    public async Task Same_product_in_two_different_units_is_accepted()
    {
        Assert.Empty(await ErrorsAsync(Quotation(lines: [Line(unit: "kg"), Line(unit: "box")])));
    }

    private static async Task AssertOnlyErrorAsync(PurchasingQuotationRequest request, string? field, string message)
    {
        var errors = await ErrorsAsync(request);
        if (field is null)
        {
            Assert.Empty(errors);
            return;
        }
        var error = Assert.Single(errors);
        Assert.Equal(field, error.Key);
        Assert.Equal(message, Assert.Single(error.Value));
    }

    private static async Task<IDictionary<string, string[]>> ErrorsAsync(PurchasingQuotationRequest request)
    {
        using var factory = new AuthenticationFactory();
        var buyer = await factory.CreateUserAsync("PurchasingManager");
        await using var database = new ApplicationDbContext(factory.DatabaseOptions);
        try
        {
            await new PurchasingQuotationService(database, TimeProvider.System)
                .CreateAsync(buyer.Id, request, CancellationToken.None);
            return new Dictionary<string, string[]>();
        }
        catch (PurchasingQuotationValidationException error)
        {
            return error.Errors;
        }
    }

    private static PurchasingQuotationRequest Quotation(PurchasingQuotationLineRequest[]? lines = null,
        string currency = "LKR", string? notes = null, DateOnly? validFrom = null, DateOnly? validUntil = null) => new()
        {
            SupplierExternalId = "supplier-1",
            SupplierNameSnapshot = "Supplier One",
            QuotationDate = new DateOnly(2026, 12, 1),
            ValidFrom = validFrom,
            ValidUntil = validUntil,
            CurrencyCode = currency,
            Notes = notes,
            Lines = lines ?? [Line()]
        };

    private static PurchasingQuotationLineRequest Line(string productId = "product-1", string unit = "kg",
        decimal quantity = 10m, decimal price = 100m) => new()
        {
            ProductExternalId = productId,
            ProductCodeSnapshot = "SKU-1",
            ProductNameSnapshot = "Coffee",
            UnitSnapshot = unit,
            QuotedQuantity = quantity,
            UnitPrice = price
        };
}
