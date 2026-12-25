using System.Globalization;
using Aurevix.Api.Auth;
using Aurevix.Api.Data;
using Aurevix.Api.Modules.Purchasing;
using Aurevix.Api.Modules.Purchasing.Notifications;
using Aurevix.Api.Modules.Purchasing.Orders;
using Aurevix.Api.Modules.Purchasing.Quotations;
using Aurevix.Api.Shared.Chat;
using Aurevix.Api.Shared.Chat.Models;
using Xunit;

namespace Aurevix.Api.Tests;

// These tests fail when a limit no longer matches the database column that stores the value.
public sealed class PurchasingLimitsTests
{
    [Fact]
    public void Text_limits_match_the_database_column_sizes()
    {
        using var factory = new AuthenticationFactory();
        using var database = new ApplicationDbContext(factory.DatabaseOptions);
        int? ColumnSize<T>(string property) =>
            database.Model.FindEntityType(typeof(T))!.FindProperty(property)!.GetMaxLength();

        Assert.Equal(PurchaseOrderLimits.MaximumNotesLength, ColumnSize<PurchaseOrder>(nameof(PurchaseOrder.Notes)));
        Assert.Equal(
            PurchaseOrderLimits.MaximumReferenceIdLength,
            ColumnSize<PurchaseOrder>(nameof(PurchaseOrder.SupplierId))
        );
        Assert.Equal(
            PurchasingQuotationLimits.MaximumNotesLength,
            ColumnSize<PurchasingQuotation>(nameof(PurchasingQuotation.Notes))
        );
        Assert.Equal(
            PurchasingQuotationLimits.MaximumExternalIdLength,
            ColumnSize<PurchasingQuotation>(nameof(PurchasingQuotation.SupplierExternalId))
        );
        Assert.Equal(
            PurchasingQuotationLimits.MaximumNameLength,
            ColumnSize<PurchasingQuotation>(nameof(PurchasingQuotation.SupplierNameSnapshot))
        );
        Assert.Equal(
            PurchasingQuotationLimits.MaximumCodeLength,
            ColumnSize<PurchasingQuotationLine>(nameof(PurchasingQuotationLine.ProductCodeSnapshot))
        );
        Assert.Equal(ChatLimits.MaximumMessageLength, ColumnSize<ChatMessage>(nameof(ChatMessage.Body)));
    }

    [Fact]
    public void Quotation_text_and_number_limits_have_the_same_value()
    {
        Assert.Equal(
            PurchasingQuotationLimits.MaximumQuantity,
            decimal.Parse(PurchasingQuotationLimits.MaximumQuantityText, CultureInfo.InvariantCulture)
        );
        Assert.Equal(
            PurchasingQuotationLimits.MaximumUnitPrice,
            decimal.Parse(PurchasingQuotationLimits.MaximumUnitPriceText, CultureInfo.InvariantCulture)
        );
    }

    [Fact]
    public void Purchasing_role_names_exist_in_the_seeded_roles()
    {
        Assert.Contains(SystemRoles.PurchasingManager, SystemRoles.All);
        Assert.Contains(SystemRoles.Supplier, SystemRoles.All);
    }

    [Theory]
    [InlineData(1, 1)]
    [InlineData(2, 5)]
    [InlineData(3, 15)]
    [InlineData(4, 60)]
    public void Email_retry_waits_longer_after_each_attempt(int attempt, int expectedMinutes)
    {
        Assert.Equal(TimeSpan.FromMinutes(expectedMinutes), EmailOutboxDeliveryService.RetryDelay(attempt));
    }
}
