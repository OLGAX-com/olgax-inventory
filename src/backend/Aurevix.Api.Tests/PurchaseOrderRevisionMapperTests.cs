using Aurevix.Api.Modules.Purchasing.Orders;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class PurchaseOrderRevisionMapperTests
{
    [Fact]
    public void First_revision_is_described_as_created()
    {
        Assert.Equal(["Draft created"], PurchaseOrderRevisionMapper.DescribeChanges(Revision(1), null));
    }

    [Fact]
    public void Saving_without_changes_is_described_as_no_differences()
    {
        Assert.Equal(
            ["Draft saved; no tracked field differences"],
            PurchaseOrderRevisionMapper.DescribeChanges(Revision(2), Revision(1))
        );
    }

    [Fact]
    public void Only_the_changed_fields_are_listed()
    {
        var current = Revision(2, notes: "Call before delivery", quantity: 20);

        var changes = PurchaseOrderRevisionMapper.DescribeChanges(current, Revision(1));

        Assert.Equal(["Notes changed", "Product lines or quantities changed"], changes);
    }

    [Fact]
    public void History_keeps_the_old_product_name_when_the_draft_changes_later()
    {
        var order = new PurchaseOrder
        {
            Lines = [new PurchaseOrderLine { ProductNameSnapshot = "Coffee 1kg", Quantity = 5 }],
        };
        var history = PurchaseOrderRevisionMapper.CreateRevision(order, "user-1", "buyer", DateTimeOffset.UnixEpoch);

        order.Lines[0].ProductNameSnapshot = "Coffee 2kg";

        Assert.Equal("Coffee 1kg", Assert.Single(history.Lines).ProductNameSnapshot);
    }

    private static PurchaseOrderRevision Revision(int number, string? notes = null, int quantity = 10) =>
        new()
        {
            Revision = number,
            SupplierId = "sup-01",
            WarehouseId = "wh-01",
            Notes = notes,
            Lines =
            [
                new PurchaseOrderRevisionLine
                {
                    LineNumber = 1,
                    ProductId = "prd-1",
                    Quantity = quantity,
                },
            ],
        };
}
