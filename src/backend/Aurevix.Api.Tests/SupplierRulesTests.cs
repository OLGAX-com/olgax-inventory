using Aurevix.Api.Modules.Supplier;
using Xunit;

namespace Aurevix.Api.Tests;

public sealed class SupplierRulesTests
{
    private static readonly DateTimeOffset Now = new(2026, 1, 10, 0, 0, 0, TimeSpan.Zero);

    [Fact]
    public void A_waiting_order_can_get_any_response() =>
        Assert.Equal(
            ["Accepted", "Needs clarification", "On hold", "Unable to fulfil"],
            SupplierOrderRules.NextResponses("Awaiting reply", null, hasReceipt: false)
        );

    [Theory]
    [InlineData("Accepted", null, false)]
    [InlineData("Unable to fulfil", null, false)]
    [InlineData("On hold", "Dispatched", false)]
    [InlineData("On hold", null, true)]
    public void A_final_or_delivered_order_has_no_new_response(string response, string? shipment, bool hasReceipt) =>
        Assert.Empty(SupplierOrderRules.NextResponses(response, shipment, hasReceipt));

    [Theory]
    [InlineData("Accepted", null, false, "Dispatched")]
    [InlineData("Accepted", "Out for Delivery", false, "Delivery Attempted,Delayed,Arrived at Warehouse")]
    [InlineData("Accepted", "Delayed", false, "In Transit,Out for Delivery,Arrived at Warehouse")]
    [InlineData("Accepted", "Arrived at Warehouse", false, "")]
    [InlineData("On hold", null, false, "")]
    [InlineData("Accepted", "In Transit", true, "")]
    public void Shipment_steps_follow_the_delivery(string response, string? shipment, bool hasReceipt, string next) =>
        Assert.Equal(next, string.Join(",", SupplierOrderRules.NextShipments(response, shipment, hasReceipt)));

    [Theory]
    [InlineData("Accepted", true, 0, false, true)]
    [InlineData("Accepted", false, 0, false, false)]
    [InlineData("Accepted", true, 1, false, false)]
    [InlineData("Accepted", true, 0, true, false)]
    [InlineData("On hold", true, 0, false, false)]
    public void An_invoice_needs_a_complete_accepted_order(
        string response,
        bool received,
        int returns,
        bool invoiced,
        bool allowed
    ) => Assert.Equal(allowed, SupplierOrderRules.CanInvoice(response, received, returns, invoiced ? Now : null));

    [Theory]
    [InlineData("0.01", true)]
    [InlineData("999999999999.99", true)]
    [InlineData("0", false)]
    [InlineData("-1", false)]
    [InlineData("1.234", false)]
    [InlineData("1000000000000", false)]
    public void Prices_are_positive_with_two_decimals(string price, bool valid) =>
        Assert.Equal(valid, SupplierLimits.IsValidPrice(decimal.Parse(price)));

    [Theory]
    [InlineData("12.50", "4", 24, null)]
    [InlineData("0", "4", 24, "Unit price")]
    [InlineData("12.50", "-1", 24, "Availability")]
    [InlineData("12.50", "4", -1, "Expiry")]
    public void Offer_problems_name_the_wrong_field(string price, string available, int hours, string? problem)
    {
        var found = SupplierOfferRules.FindProblem(
            decimal.Parse(price),
            decimal.Parse(available),
            Now.AddHours(hours),
            Now
        );

        if (problem is null)
            Assert.Null(found);
        else
            Assert.StartsWith(problem, found);
    }

    [Fact]
    public void A_draft_proposal_needs_only_a_name()
    {
        var offer = new Offer("Tea", "", "", "", "", "", "", "", "", "", "", "", "", "");

        Assert.True(SupplierProposalRules.IsValidOffer(offer, submit: false));
        Assert.False(SupplierProposalRules.IsValidOffer(offer, submit: true));
        Assert.False(SupplierProposalRules.IsValidOffer(offer with { Price = "free" }, submit: false));
        Assert.True(
            SupplierProposalRules.IsValidOffer(
                offer with
                {
                    Category = "Drinks",
                    Description = "Black tea",
                    Price = "12.50",
                    Moq = "1",
                },
                submit: true
            )
        );
    }

    [Fact]
    public void Proposal_lines_use_each_product_once()
    {
        var line = new SupplierProposalLineInput(Guid.NewGuid(), 1, 12.50m, 1, null);

        Assert.True(SupplierProposalRules.AreValidLines([line]));
        Assert.False(SupplierProposalRules.AreValidLines([line, line]));
        Assert.False(SupplierProposalRules.AreValidLines([line with { MinimumOrderQuantity = 0 }]));
    }
}
